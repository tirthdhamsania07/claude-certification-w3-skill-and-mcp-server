# Validation task (identical prompt for both modes)

Run from the repo root. Both experiments started from the same `main` commit (`6b67ba2`), on separate branches, with the same model and the same prompt below.

```text
Add input validation to the task API's create and update endpoints (`POST /tasks` and `PUT /tasks/:id`).

Rules:
- `title`: required on create; when provided on update, must be a non-empty string after trimming and at most 100 characters.
- `priority`: optional; when provided must be one of `low`, `medium`, or `high`. On create it defaults to `medium`.
- `done`: on update, when provided it must be a boolean.
- Reject unknown fields on both endpoints.
- On invalid input, return HTTP 400 with JSON `{ "error": "Validation failed", "fields": { "<field>": "<message>" } }` and do not change stored data.
- Accepted titles are trimmed before saving.
- Non-object JSON bodies (for example `null` or an array) count as invalid input.

Keep existing valid behaviour working, add tests for the validation rules, and make sure `npm test` passes.
```

Both runs were executed non-interactively with Claude Code 2.1.358 (`claude -p`). The plan-mode run used `--permission-mode plan`, then resumed the same session with `--permission-mode acceptEdits` to simulate approving the presented plan. The direct run used `--permission-mode acceptEdits` from the start. Both runs could Read, Grep, Glob, Edit, Write, and Bash.
