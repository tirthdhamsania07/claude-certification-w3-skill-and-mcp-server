# Claude Code Skill, MCP Server, and Plan Mode vs Direct Execution

This is my Day 18 lab for Claude Code Configuration and Workflows. It has three parts:

1. A custom `/code-review` skill.
2. A read-only GitHub MCP server.
3. A side-by-side test of plan mode and direct execution on the same task.

The app in this repo is a small Node.js Task API with no dependencies. You need Node 20 or newer.

```bash
npm test    # 9 tests on main
npm start   # runs on http://localhost:3000
```

The API has five routes: `GET /health`, `GET /tasks`, `POST /tasks`, `GET /tasks/:id`, and `PUT /tasks/:id`. Tasks are stored in memory, and `main` does not validate input yet.

## 1. The `/code-review` skill

The skill lives in `.claude/skills/code-review/`. It runs its own script, `scripts/review-context.mjs`, to collect the changed files, the diff, any new files, and the current test result. Then it checks the changes for bugs, missing tests, and project conventions. The report has four parts:

- **Blocking**: real bugs or regressions
- **Missing tests**: behaviour with no test
- **Nits**: small optional fixes
- **Verdict**: `Approve` or `Request changes`

The skill only reads files. It never edits or commits anything.

To use it in Claude Code:

```text
/code-review
/code-review main
```

I tested it on a branch with half-finished validation. It came back with **Request changes**. It found that a `null` body caused a 500 error, blank titles were accepted, `priority` was never checked, and tests were missing. The full output is in `examples/skill-review-output.md`.

## 2. The GitHub MCP server

`.mcp.json` adds GitHub's hosted MCP server to the project. It is read-only and only turns on the `repos` and `issues` tools.

The token comes from an environment variable, so no secret is saved in the repo:

```powershell
$env:GITHUB_PAT = "<your read-only GitHub token>"
```

I checked that the server connected and called `get_file_contents` to read `CLAUDE.md` back from GitHub. It worked.

## 3. Plan mode vs direct execution

I gave both modes the same prompt: add input validation to `POST /tasks` and `PUT /tasks/:id`, return 400 with field errors on bad input, and add tests. The exact prompt is in `examples/validation-task.md`.

| | Plan mode | Direct execution |
|---|---|---|
| Time | 76.8 s | 47.1 s |
| Turns | 18 | 10 |
| Tests passing | 43 | 30 |
| Review | Approve | Approve |

Plan mode took about 30 seconds longer, but it wrote a shorter validation file and more tests. Direct execution was faster and still passed everything. For a small, clear task like this one, I would use direct execution. For bigger or unclear changes, plan mode is the safer choice.

Each run is kept on its own branch:

- `exp/plan-mode`, written up in `examples/plan-mode.md`
- `exp/direct`, written up in `examples/direct-execution.md`

## Final version

The `final` branch is the cleaned-up plan-mode result. It has 48 passing tests and is the one I would keep. `main` has the baseline app, the skill, and the MCP setup.

## Docs I used

- Claude Code skills: https://code.claude.com/docs/en/skills
- Claude Code MCP: https://code.claude.com/docs/en/mcp
- Permission modes: https://code.claude.com/docs/en/permission-modes
- GitHub MCP server: https://github.com/github/github-mcp-server
