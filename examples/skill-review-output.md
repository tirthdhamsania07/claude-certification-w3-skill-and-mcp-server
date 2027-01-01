# Skill test: /code-review on a seeded-bug branch

Command (run from the repo root, branch `wip/skill-check`):

```bash
claude -p "/code-review main" --allowedTools "Skill Read Grep Glob Bash" --output-format json
```

The input diff is in [`skill-review.diff`](skill-review.diff). It deliberately implements only part of the validation task: empty-string title checks on POST and PUT, but no trimming, no 100-character cap, no priority or done validation, no unknown-field rejection, no null-body guard, and only one new test.

Claude Code result metadata: `is_error=False`, `num_turns=4`, `duration_ms=23836`.

## Output

## Blocking

- `src/routes/tasks.js:9` — `body.title` throws when the JSON body is `null`, so `POST /tasks` with body `null` returns 500 instead of 400. The new validation runs before the crash point is guarded. Probed: `POST /tasks` with `null` → `500 {"error":"Internal server error"}`. The same crash exists on the `body.priority` line (15), so it predates this diff, but the diff adds the validation that should have returned 400.
- `src/routes/tasks.js:31` — `Object.hasOwn(body, 'title')` throws on a `null` body, so `PUT /tasks/1` with body `null` returns 500. Probed: `PUT /tasks/1` with `null` → `500`. This is the same pre-existing null-body crash, and it sits on the line the diff adds.
- `src/routes/tasks.js:9` and `src/routes/tasks.js:31` — whitespace-only titles are accepted. `"   "` passes the non-empty check, so `POST` returns 201 and `PUT` returns 200 with `title: "  "`. The rule says "Title is required" but a blank title is stored. Probed: `POST {"title":"   "}` → 201, `PUT {"title":"  "}` → 200. Trimming the title before the check would fix it.
- `src/routes/tasks.js:15` — `priority` is not validated on create, so any value is stored. Probed: `POST {"title":"x","priority":42}` → 201 with `priority: 42`. This predates the diff, but the diff adds validation for `title` only and leaves the same kind of invalid input accepted.

## Missing tests

- `test/validation.test.js` — only `POST` with `title: ""` is covered. There is no test for `POST` with a missing title or a non-string title (for example `7`), which the new branch rejects.
- `test/validation.test.js` — no test for `PUT /tasks/:id` with an empty title (the new branch at `src/routes/tasks.js:31`), nor for `PUT` with a non-string title.
- `test/validation.test.js` — no test for whitespace-only titles on either route, and no accepted-case test for a valid title on `PUT`.
- `test/validation.test.js` — no test for a `null` JSON body on `POST` or `PUT`.

## Nits

- `src/routes/tasks.js:32` — the `PUT` message reads "Title must not be empty" even when the value is a number, where `POST` says "Title is required". Use one message for both cases, for example "Title must be a non-empty string".

## Verdict

Request changes: the new validation still lets a `null` body return 500, accepts blank titles, and is tested only for one `POST` case, so the diff does not yet meet the rule that invalid input returns a 400.