---
name: code-review
description: Reviews the current changes or a branch diff for bugs, regressions, missing tests, and project convention violations. Use when the user asks for a code review, a pre-commit or pre-push check, or to review a diff or pull request.
argument-hint: "[base-ref]"
---

# Code review

Review the diff like a careful senior reviewer. Do not edit files and do not commit.

## Steps

1. Run the context script. It prints the commits, changed files, diff, and current test result:

   ```bash
   node .claude/skills/code-review/scripts/review-context.mjs $ARGUMENTS
   ```

2. Read the full changed files (not just the diff) plus any callers and tests needed to judge correctness.
3. Check for issues in this priority order:
   - **Bugs and regressions**: wrong status codes, invalid input accepted or crashing the server, stored data changed before validation succeeds, unknown fields silently applied, edge cases with trimming or types.
   - **Missing tests**: each new rule or branch should have a test for both the accepted and rejected cases.
   - **Conventions**: ES modules, no third-party dependencies, routes in `src/routes/`, JSON responses, secrets never committed.
4. Report only real issues with a concrete failure scenario. Do not pad the review with style nits.

## Output

Use this exact structure:

## Blocking

- `path:line` — issue, why it matters, and the failing scenario. Write `None.` if there are no blocking issues.

## Missing tests

- `path` — behaviour not covered. Write `None.` if nothing is missing.

## Nits

- `path:line` — optional improvement. Write `None.` if there are no nits.

## Verdict

`Approve` or `Request changes`, followed by one sentence of justification.
