#!/usr/bin/env node
// Collects git changes and test output for the code-review skill.
// Usage: node review-context.mjs [base-ref]
import { spawnSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import process from 'node:process';

// Output is capped so a large change or a big test run cannot flood Claude's context.
const LIMITS = {
  diffChars: 40000,
  testChars: 8000,
  untrackedFiles: 50,
  untrackedFileBytes: 256 * 1024,
  untrackedFileChars: 12000,
  untrackedTotalChars: 40000,
};

const baseArg = (process.argv[2] ?? '').trim();

if (baseArg && !/^[A-Za-z0-9._/-]+$/.test(baseArg)) {
  console.error(`Invalid base ref: ${baseArg}`);
  process.exit(2);
}

function run(command, args) {
  const result = spawnSync(command, args, {
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  });
  return {
    ok: result.status === 0,
    status: result.status,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  };
}

function git(...args) {
  return run('git', args);
}

function clip(text, limit, label) {
  if (text.length <= limit) return text;
  return `${text.slice(0, limit)}\n\n[${label} truncated: ${text.length - limit} more characters]`;
}

// Use a fence longer than any backtick run in the text so the block never ends early.
function codeBlock(text, lang = 'text') {
  const runs = text.match(/`+/g) ?? [];
  const longest = runs.reduce((max, run) => Math.max(max, run.length), 0);
  const fence = '`'.repeat(Math.max(3, longest + 1));
  return `${fence}${lang}\n${text}\n${fence}`;
}

// New files that Git would add. Ignored files (.env, local settings, node_modules) are left out.
function listUntrackedFiles() {
  const result = git('ls-files', '--others', '--exclude-standard', '-z');
  return result.ok ? result.stdout.split('\0').filter(Boolean) : [];
}

// Pick what to review: an explicit base ref, the working tree, or the current branch against main.
function findDiffTarget() {
  if (baseArg) {
    return { range: `${baseArg}...HEAD`, label: `${baseArg}...HEAD`, base: baseArg };
  }

  const changed = git('diff', '--name-only', 'HEAD');
  const untracked = listUntrackedFiles();
  if ((changed.ok && changed.stdout.trim() !== '') || untracked.length > 0) {
    return { range: 'HEAD', label: 'working tree (vs HEAD)', untracked };
  }

  const hasMain = git('rev-parse', '--verify', '--quiet', 'main');
  if (hasMain.ok) {
    const branchDiff = git('diff', '--name-only', 'main...HEAD');
    if (branchDiff.ok && branchDiff.stdout.trim() !== '') {
      return { range: 'main...HEAD', label: 'branch vs main', base: 'main' };
    }
  }

  return null;
}

function renderUntracked(files) {
  const out = [
    '## Untracked files (new, not ignored)',
    '',
    'These files are not part of `git diff` yet. Treat them as newly added files.',
    '',
  ];
  const skipped = [];
  let totalChars = 0;
  let shown = 0;

  for (const file of files) {
    if (shown >= LIMITS.untrackedFiles) {
      skipped.push(`${file} (file limit reached)`);
      continue;
    }
    if (totalChars >= LIMITS.untrackedTotalChars) {
      skipped.push(`${file} (total size limit reached)`);
      continue;
    }

    let buffer;
    try {
      const info = statSync(file);
      if (!info.isFile()) {
        skipped.push(`${file} (not a regular file)`);
        continue;
      }
      if (info.size > LIMITS.untrackedFileBytes) {
        skipped.push(`${file} (${info.size} bytes, larger than ${LIMITS.untrackedFileBytes})`);
        continue;
      }
      buffer = readFileSync(file);
    } catch {
      skipped.push(`${file} (could not read)`);
      continue;
    }

    if (buffer.includes(0)) {
      skipped.push(`${file} (binary)`);
      continue;
    }

    const text = buffer.toString('utf8');
    const room = Math.min(LIMITS.untrackedFileChars, LIMITS.untrackedTotalChars - totalChars);
    out.push(`### \`${file}\` (new, untracked)`, '', codeBlock(clip(text, room, `\`${file}\` contents`)), '');
    totalChars += Math.min(text.length, room);
    shown++;
  }

  if (skipped.length > 0) {
    out.push('### Skipped untracked files', '', ...skipped.map((item) => `- \`${item}\``), '');
  }

  return out;
}

function renderDiff(target) {
  const out = [`Diff range: \`${target.label}\``, ''];

  if (target.range !== 'HEAD') {
    const log = git('log', '--oneline', `${target.base}..HEAD`);
    if (log.ok && log.stdout.trim() !== '') {
      out.push('## Commits', '', codeBlock(log.stdout.trim()), '');
    }
  }

  const files = git('diff', '--name-status', target.range);
  out.push('## Changed files', '');
  out.push(files.ok && files.stdout.trim() !== '' ? codeBlock(files.stdout.trim()) : '_None._', '');

  const diff = git('diff', '--unified=4', '--no-color', target.range);
  out.push('## Diff', '');
  out.push(
    diff.ok && diff.stdout.trim() !== ''
      ? codeBlock(clip(diff.stdout.trimEnd(), LIMITS.diffChars, 'Diff'), 'diff')
      : '_Empty diff._',
    '',
  );

  return out;
}

const target = findDiffTarget();
const out = ['# Review context', ''];

if (!target) {
  out.push('No diff found for the working tree or the current branch against `main`.');
  out.push('Pass a base ref to compare against, for example: `node review-context.mjs main`.');
  out.push('');
} else {
  out.push(...renderDiff(target));
  if (target.untracked?.length > 0) {
    out.push(...renderUntracked(target.untracked));
  }
}

const tests = run(process.execPath, ['--test']);
const testOutput = `${tests.stdout}${tests.stderr ? `\n${tests.stderr}` : ''}`.trim();
out.push('## Test run (`node --test`)', '');
out.push(tests.ok ? `Result: PASS (exit ${tests.status})` : `Result: FAIL (exit ${tests.status})`, '');
out.push(codeBlock(clip(testOutput, LIMITS.testChars, 'Test output')));

console.log(out.join('\n'));
