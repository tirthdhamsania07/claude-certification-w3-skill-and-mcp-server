#!/usr/bin/env node
// Collects the commits, changed files, diff, and test result for the code-review skill.
// Usage: node review-context.mjs [base-ref]
import { spawnSync } from 'node:child_process';
import process from 'node:process';

const MAX_DIFF_CHARS = 40000;
const MAX_TEST_CHARS = 8000;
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

let range = null;
let label = '';
let base = baseArg;

if (baseArg) {
  range = `${baseArg}...HEAD`;
  label = range;
} else {
  const workingTree = git(['diff', '--name-only', 'HEAD']);
  if (workingTree.ok && workingTree.stdout.trim() !== '') {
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

  const log =
    range === 'HEAD'
      ? git(['log', '-1', '--oneline'])
      : git(['log', '--oneline', `${base}..HEAD`]);
  if (log.ok && log.stdout.trim() !== '') {
    out.push('## Commits', '', '```text', log.stdout.trim(), '```', '');
  }

  const files = git(['diff', '--name-status', range]);
  out.push('## Changed files', '');
  out.push(files.ok && files.stdout.trim() !== '' ? `\`\`\`text\n${files.stdout.trim()}\n\`\`\`` : '_None._');
  out.push('');

  const diff = git(['diff', '--unified=4', '--no-color', range]);
  out.push('## Diff', '');
  out.push(
    diff.ok && diff.stdout.trim() !== ''
      ? `\`\`\`diff\n${clip(diff.stdout.trimEnd(), MAX_DIFF_CHARS, 'Diff')}\n\`\`\``
      : '_Empty diff._',
  );
  out.push('');
}

const tests = run(process.execPath, ['--test']);
const testOutput = `${tests.stdout}${tests.stderr ? `\n${tests.stderr}` : ''}`.trim();
out.push('## Test run (`node --test`)', '');
out.push(tests.ok ? `Result: PASS (exit ${tests.status})` : `Result: FAIL (exit ${tests.status})`, '');
out.push('```text', clip(testOutput, MAX_TEST_CHARS, 'Test output'), '```');

console.log(out.join('\n'));
