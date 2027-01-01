#!/usr/bin/env node
// Collects the commits, changed files, diff, untracked files, and test result
// for the code-review skill.
// Usage: node review-context.mjs [base-ref]
import { spawnSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import process from 'node:process';

const MAX_DIFF_CHARS = 40000;
const MAX_TEST_CHARS = 8000;
const MAX_UNTRACKED_FILES = 50;
const MAX_UNTRACKED_FILE_BYTES = 256 * 1024;
const MAX_UNTRACKED_FILE_CHARS = 12000;
const MAX_UNTRACKED_TOTAL_CHARS = 40000;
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
    error: result.error,
  };
}

function git(args) {
  return run('git', args);
}

function clip(text, limit, label) {
  if (text.length <= limit) return text;
  return `${text.slice(0, limit)}\n\n[${label} truncated: ${text.length - limit} more characters]`;
}

function fenced(text, lang = 'text') {
  const longestRun = Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length));
  const marker = '`'.repeat(Math.max(3, longestRun + 1));
  return `${marker}${lang}\n${text}\n${marker}`;
}

// Untracked files that Git would add: ignored files (.env, local settings, node_modules) stay out.
function listUntrackedFiles() {
  const result = git(['ls-files', '--others', '--exclude-standard', '-z']);
  if (!result.ok) return [];
  return result.stdout.split('\0').filter(Boolean);
}

let range = null;
let label = '';
let base = baseArg;
let untracked = [];

if (baseArg) {
  range = `${baseArg}...HEAD`;
  label = range;
} else {
  const trackedChanges = git(['diff', '--name-only', 'HEAD']);
  const hasTrackedChanges = trackedChanges.ok && trackedChanges.stdout.trim() !== '';
  untracked = listUntrackedFiles();

  if (hasTrackedChanges || untracked.length > 0) {
    range = 'HEAD';
    label = 'working tree (vs HEAD)';
  } else {
    const hasMain = git(['rev-parse', '--verify', '--quiet', 'main']);
    if (hasMain.ok) {
      const branchDiff = git(['diff', '--name-only', 'main...HEAD']);
      if (branchDiff.ok && branchDiff.stdout.trim() !== '') {
        range = 'main...HEAD';
        label = 'branch vs main';
        base = 'main';
      }
    }
  }
}

const out = ['# Review context', ''];

if (!range) {
  out.push('No diff found for the working tree or the current branch against `main`.');
  out.push('Pass a base ref to compare against, for example: `node review-context.mjs main`.');
  out.push('');
} else {
  out.push(`Diff range: \`${label}\``, '');

  if (range !== 'HEAD') {
    const log = git(['log', '--oneline', `${base}..HEAD`]);
    if (log.ok && log.stdout.trim() !== '') {
      out.push('## Commits', '', fenced(log.stdout.trim(), 'text'), '');
    }
  }

  const files = git(['diff', '--name-status', range]);
  out.push('## Changed files', '');
  out.push(files.ok && files.stdout.trim() !== '' ? fenced(files.stdout.trim(), 'text') : '_None._');
  out.push('');

  const diff = git(['diff', '--unified=4', '--no-color', range]);
  out.push('## Diff', '');
  out.push(
    diff.ok && diff.stdout.trim() !== ''
      ? fenced(clip(diff.stdout.trimEnd(), MAX_DIFF_CHARS, 'Diff'), 'diff')
      : '_Empty diff._',
  );
  out.push('');

  if (untracked.length > 0) {
    out.push('## Untracked files (new, not ignored)', '');
    out.push('These files are not part of `git diff` yet. Treat them as newly added files.', '');

    let totalChars = 0;
    let shown = 0;
    const skipped = [];

    for (const file of untracked) {
      if (shown >= MAX_UNTRACKED_FILES) {
        skipped.push(`${file} (file limit reached)`);
        continue;
      }

      let info;
      try {
        info = statSync(file);
      } catch {
        skipped.push(`${file} (could not read)`);
        continue;
      }
      if (!info.isFile()) {
        skipped.push(`${file} (not a regular file)`);
        continue;
      }
      if (info.size > MAX_UNTRACKED_FILE_BYTES) {
        skipped.push(`${file} (${info.size} bytes, larger than ${MAX_UNTRACKED_FILE_BYTES})`);
        continue;
      }
      if (totalChars >= MAX_UNTRACKED_TOTAL_CHARS) {
        skipped.push(`${file} (total size limit reached)`);
        continue;
      }

      let buffer;
      try {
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
      const budget = Math.min(MAX_UNTRACKED_FILE_CHARS, MAX_UNTRACKED_TOTAL_CHARS - totalChars);
      out.push(`### \`${file}\` (new, untracked)`, '');
      out.push(fenced(clip(text, budget, `\`${file}\` contents`), 'text'), '');
      totalChars += Math.min(text.length, budget);
      shown++;
    }

    if (skipped.length > 0) {
      out.push('### Skipped untracked files', '');
      for (const item of skipped) out.push(`- \`${item}\``);
      out.push('');
    }
  }
}

const tests = run(process.execPath, ['--test']);
const testOutput = `${tests.stdout}${tests.stderr ? `\n${tests.stderr}` : ''}`.trim();
out.push('## Test run (`node --test`)', '');
out.push(tests.ok ? `Result: PASS (exit ${tests.status})` : `Result: FAIL (exit ${tests.status})`, '');
out.push(fenced(clip(testOutput, MAX_TEST_CHARS, 'Test output'), 'text'));

console.log(out.join('\n'));
