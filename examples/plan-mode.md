# Plan mode run

- Branch: `exp/plan-mode` (commit `e657dda`)
- Baseline: `main` at `6b67ba2`
- Prompt: [validation-task.md](validation-task.md)
- Compare: https://github.com/tirthdhamsania07/claude-certification-w3-skill-and-mcp-server/compare/main...exp/plan-mode

## Phase 1 — plan (no code changes)

```bash
claude -p "<validation task prompt>" \
  --permission-mode plan \
  --allowedTools "Read Grep Glob Bash" \
  --output-format json
```

| Metric | Value |
|---|---|
| Wall-clock time (stopwatch, prompt to plan returned) | **28.5 s** |
| Claude-reported duration | 24,460 ms |
| Turns | 9 |
| Files changed | none |

### Plan produced

The plan was saved by Claude Code to `~/.claude/plans/add-input-validation-to-clever-ripple.md` and shown in the response:

````markdown
# Input validation for `POST /tasks` and `PUT /tasks/:id`

## Context
`src/routes/tasks.js` passes request bodies to the store unchecked. Missing or wrongly typed values are saved, and a `null` body throws and returns 500. The goal is a 400 response with per-field messages, no change to stored data on bad input, and unchanged behaviour for valid requests.

## Changes

### 1. New `src/validation.js`
Export `validateCreate(body)` and `validateUpdate(body)`, sharing one helper. Each returns `{ value }` or `{ fields }`.

| Field | Create | Update | Message |
|---|---|---|---|
| `title` | required | optional | `is required` / `must be a string` / `must not be empty` / `must be at most 100 characters` |
| `priority` | optional | optional | `must be one of: low, medium, high` |
| `done` | unknown field | optional | `must be a boolean` |
| anything else | rejected | rejected | `unknown field` |

- A `null`, array or primitive body gives `fields: { body: "must be a JSON object" }`.
- Trim the title first, then check for empty and length. `value` holds the trimmed title.
- Report all invalid fields at once.
- Collect errors in a `Map` and convert with `Object.fromEntries`. With `fields[key] = ...`, a JSON key of `__proto__` would be silently lost and the request accepted.

### 2. `src/routes/tasks.js`
- POST: validate, return `reply(400, { error: 'Validation failed', fields })` on failure, else `store.create(value)`. The `medium` default moves to `value.priority ?? 'medium'`.
- PUT: keep the 404 check first, then validate, then `store.update(id, value)`. This replaces the manual key-copy loop.
- Validation runs before any store call, so a rejected create does not use up an id.

`src/app.js` and `src/store.js` stay as they are. Malformed JSON keeps its existing `{ "error": "Invalid JSON body" }` response.

### 3. New `test/validation.test.js`
Start a fresh app per test, since `test/app.test.js` depends on specific ids and counts. Reuse its `createApp()` and `request` pattern.

- Create: missing title, empty body, non-string, whitespace only, 101 characters, bad or `null` priority, `done`, `id`, `__proto__`, several errors at once.
- Update: bad title, bad priority, `done: "true"`, unknown field, a mix of valid and invalid fields.
- Both: `null`, array and string bodies.
- After each rejection, `GET` shows the data unchanged.
- Accepted: titles trimmed, exactly 100 characters (including with surrounding spaces), each priority, partial update, `{}` update.

### 4. `README.md`
Replace the "does not validate request bodies yet" line with the rules and the 400 response shape.

## Judgement calls to check
- `done` on create is rejected as an unknown field. It is silently ignored today.
- `priority: null` is rejected. On create it currently becomes `medium`.
- An empty `PUT` body or `{}` stays a valid no-op.
- `PUT` to a missing id returns 404 even if the body is also invalid.
- The 100-character limit counts Unicode code points (`[...title].length`), so an emoji such as 🚀 counts once.

## Verification
1. Run `npm test`: the existing and new tests pass.
2. Run `npm start`, send one valid and one invalid `POST /tasks`, then `GET /tasks` to confirm only the valid task was stored.
````

## Phase 2 — approve and implement

```bash
claude -p "Approve the plan and implement it now. Run npm test when done." \
  --resume af035505-2433-41c6-aae1-52fa1f8c7617 \
  --permission-mode acceptEdits \
  --allowedTools "Read Grep Glob Edit Write Bash" \
  --output-format json
```

| Metric | Value |
|---|---|
| Wall-clock time (stopwatch) | **48.3 s** |
| Claude-reported duration | 44,238 ms |
| Turns | 9 |
| Files changed | `README.md` (+20/−1), `src/routes/tasks.js` (+18/−7), new `src/validation.js` (+63), new `test/validation.test.js` (+293) |

Claude's final response:

> Validation is in place on `POST /tasks` and `PUT /tasks/:id`, and `npm test` passes: 43 tests, 0 failures.
>
> - **`src/validation.js`** (new): `validateCreate` and `validateUpdate` return either the cleaned values or a `fields` error map. Every invalid field is reported in one response.
> - **`src/routes/tasks.js`**: both endpoints validate before touching the store, so rejected input changes nothing and uses no id. The `medium` default on create is unchanged. The manual key-copy loop in PUT is replaced by the validated values.
> - **`test/validation.test.js`** (new): tests covering each rule on both endpoints, non-object bodies, unchanged stored data after each rejection, and the accepted edge cases.
> - **`README.md`**: the "does not validate yet" line is replaced with the rules and the 400 response shape.
>
> Behaviour to be aware of: `done` on create is now rejected as an unknown field; `priority: null` is now rejected; the 100-character limit counts Unicode characters; a `__proto__` key in a body is rejected as an unknown field.

**Verified by me after the run:** `npm test` → **43 passed, 0 failed** (9 baseline tests + 34 new tests; Claude's prose miscounted them as "14 existing" and "29 tests", so the test runner count is used here). The branch diff is +387/−7 across 4 files.

## Independent check with our own `code-review` skill

Command: `claude -p "/code-review main" --allowedTools "Skill Read Grep Glob Bash" --output-format json` on this branch (wall 21.8 s, 17,811 ms, 3 turns).

- **Blocking:** None.
- **Missing tests:** PUT title of exactly 100 characters; PUT with each priority value is not fully exercised; PUT `priority: null` and `title: null` not covered (same branches as POST, low risk).
- **Nits:** None.
- **Verdict:** **Approve** — validation runs before any mutation, rejected and accepted paths are covered for both endpoints, all 43 tests pass.

## Total for plan mode

| Metric | Value |
|---|---|
| Wall-clock time (plan + implementation) | **76.8 s** |
| Claude-reported duration | 68,698 ms (24,460 + 44,238) |
| Turns | 18 (9 + 9) |
| Tests | 43 passing |
