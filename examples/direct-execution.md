# Direct execution run

- Branch: `exp/direct` (commit `02ed0cf`)
- Baseline: `main` at `6b67ba2`
- Prompt: [validation-task.md](validation-task.md)
- Compare: https://github.com/tirthdhamsania07/claude-certification-w3-skill-and-mcp-server/compare/main...exp/direct

## Run

```bash
claude -p "<validation task prompt>" \
  --permission-mode acceptEdits \
  --allowedTools "Read Grep Glob Edit Write Bash" \
  --output-format json
```

| Metric | Value |
|---|---|
| Wall-clock time (stopwatch, prompt to final response) | **47.1 s** |
| Claude-reported duration | 42,945 ms |
| Turns | 10 |
| Files changed | `README.md` (+1/−1), `src/routes/tasks.js` (+18/−7), new `src/validation.js` (+99), `test/app.test.js` (+182) |

Claude went straight to editing with no plan presented first.

Claude's final response:

> Validation is now in place on `POST /tasks` and `PUT /tasks/:id`, and `npm test` passes: 30 tests, the 9 existing ones plus 21 new ones. I did not commit anything.
>
> **What changed**
> - **`src/validation.js`** (new): `validateCreate` and `validateUpdate` check the rules you listed and return either the cleaned values or a `fields` map.
> - **`src/routes/tasks.js`**: both endpoints run validation before touching the store, so invalid input leaves stored data unchanged. Invalid input returns 400 with `{ "error": "Validation failed", "fields": { ... } }`.
> - **`test/app.test.js`**: new tests appended at the end, so the existing id-sequence assertions still hold.
> - **`README.md`**: the endpoint section now describes the validation rules.
>
> **Choices I made where the spec was open**
> - Create uses the same title rules as update: non-empty after trimming and the 100-character limit.
> - Non-object bodies (`null`, arrays, strings, numbers) return 400 with `fields: { "body": "Request body must be a JSON object" }`. Before this change, a `null` body crashed the handler with a 500.
> - `priority: null` is rejected on create; omitting the field still defaults to `medium`.
> - Length is counted in code points, so an emoji counts as one character, not two.
> - An empty `PUT {}` is still accepted and returns the task unchanged, as it did before.
> - Unknown-field errors name the offending key, e.g. `fields: { "color": "Unknown field" }`.

**Verified by me after the run:** `npm test` → **30 passed, 0 failed** (9 baseline tests + 21 new tests). The branch diff is +294/−7 across 4 files.

## Independent check with our own `code-review` skill

Command: `claude -p "/code-review main" --allowedTools "Skill Read Grep Glob Bash" --output-format json` on this branch (wall 28.0 s, 23,906 ms, 5 turns).

- **Blocking:** None. Validation runs before `store.create`/`store.update`; non-object bodies and unknown fields return 400.
- **Missing tests:** padding around a valid 100-character title; 100-emoji vs 101-emoji boundary; PUT boundary case; `done` on create now rejected as an unknown field (behaviour change) with no test pinning it down.
- **Nits:** PUT now returns 400 for extra fields where the baseline ignored them — intended and documented, but worth calling out as a behaviour change.
- **Verdict:** **Approve** — validation logic is correct and the full suite passes (30/30), with only missing boundary tests and one documented breaking change to flag.
