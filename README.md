# Claude Code Skill, MCP Server, and Plan Mode vs Direct Execution

Day 18 lab (Claude Code Configuration and Workflows). This repo contains:

1. A custom Claude Code **skill** — `/code-review` — with its own context-gathering script.
2. A project-scoped **MCP server** config — GitHub's remote MCP server, read-only — with a tested tool call.
3. A **plan mode vs direct execution** comparison on one identical task, including verified timings, tests, and an independent review of both results.

> **Where things live:** `main` holds the baseline Task API, the skill, the MCP config, and all documentation. The two measured validation implementations live on the experiment branches `exp/plan-mode` and `exp/direct` and are left unchanged as evidence. The cleaned reference implementation from the plan-mode run lives on [`final`](https://github.com/tirthdhamsania07/claude-certification-w3-skill-and-mcp-server/tree/final).

## Requirements and quick start

- **Node.js 20 or newer** (tested with Node 24.24.0). There are no npm dependencies to install.
- **Claude Code 2.1.358** for reproducing the skill and plan-vs-direct runs (only needed for those; `npm test` needs just Node).
- **Git**.
- **`GITHUB_PAT`** environment variable for the GitHub MCP server — optional; needed only to connect the MCP server, not for tests or the skill.

```bash
git clone https://github.com/tirthdhamsania07/claude-certification-w3-skill-and-mcp-server.git
cd claude-certification-w3-skill-and-mcp-server
npm test   # 9 baseline tests on main

git switch final
npm test   # 48 tests on the cleaned reference implementation
```

## Repository layout

```text
.
├── .claude/
│   └── skills/
│       └── code-review/
│           ├── SKILL.md                       # skill instructions + frontmatter
│           └── scripts/review-context.mjs     # gathers diff, untracked files, test result
├── .mcp.json                                  # project-scoped GitHub MCP server (read-only)
├── .gitignore                                 # ignores env files and local settings
├── CLAUDE.md                                  # project instructions for Claude Code
├── package.json                               # zero-dependency Node project
├── src/                                       # small Task API used as the lab baseline
│   ├── app.js
│   ├── routes/tasks.js
│   ├── store.js
│   └── server.js
├── test/app.test.js                           # 9 baseline tests
├── examples/
│   ├── validation-task.md                     # the exact prompt used in both modes
│   ├── plan-mode.md                           # plan output, timings, result, review
│   ├── direct-execution.md                    # direct run timings, result, review
│   ├── skill-review.diff                      # seeded-bug diff used to test the skill
│   └── skill-review-output.md                 # actual /code-review output
└── README.md
```

Two experiment branches contain the actual implementations compared below:

- [`exp/plan-mode`](https://github.com/tirthdhamsania07/claude-certification-w3-skill-and-mcp-server/tree/exp/plan-mode) ([compare with main](https://github.com/tirthdhamsania07/claude-certification-w3-skill-and-mcp-server/compare/main...exp/plan-mode))
- [`exp/direct`](https://github.com/tirthdhamsania07/claude-certification-w3-skill-and-mcp-server/tree/exp/direct) ([compare with main](https://github.com/tirthdhamsania07/claude-certification-w3-skill-and-mcp-server/compare/main...exp/direct))

The cleaned reference implementation lives on [`final`](https://github.com/tirthdhamsania07/claude-certification-w3-skill-and-mcp-server/tree/final). It is the plan-mode result with a small readability cleanup and the extra boundary tests from the reviews.

## Starter Task API

The repo started from a small zero-dependency Node.js JSON API committed as `bb8f833`:

```bash
npm test     # 9 baseline tests
npm start    # http://localhost:3000
```

Endpoints: `GET /health`, `GET /tasks`, `POST /tasks`, `GET /tasks/:id`, `PUT /tasks/:id`. The baseline stored tasks in memory and did **not** validate request bodies — that gap is the task used for the plan-vs-direct comparison.

## 1. Custom skill: `/code-review`

**Location:** `.claude/skills/code-review/SKILL.md` (project skill — anyone cloning the repo gets it).

**Frontmatter:**

```yaml
---
name: code-review
description: Reviews the current changes or a branch diff for bugs, regressions, missing tests, and project convention violations. Use when the user asks for a code review, a pre-commit or pre-push check, or to review a diff or pull request.
argument-hint: "[base-ref]"
---
```

**What it does**

1. Runs its own script, `.claude/skills/code-review/scripts/review-context.mjs`, which prints the changed files, unified diff, any new **untracked** files (ignored files such as `.env` are excluded), commits for branch comparisons, and the current `node --test` result for the working tree, the branch against `main`, or an explicit base ref.
2. Reads the full changed files and callers, then checks for bugs/regressions, missing tests, and project conventions (ES modules, no dependencies, routes in `src/routes/`, JSON responses).
3. Outputs a fixed format: **Blocking**, **Missing tests**, **Nits**, **Verdict** (`Approve` / `Request changes`). It does not edit files.

**How to invoke**

```bash
# from the repo root in an interactive Claude Code session
/code-review              # reviews working tree or current branch vs main
/code-review main         # reviews current branch against main
```

Or ask in plain language ("review my changes"); Claude can load the skill automatically from its description. Headless:

```bash
claude -p "/code-review main" --allowedTools "Skill Read Grep Glob Bash"
```

**How it was tested**

I created a temporary branch with a deliberately incomplete validation change ([`examples/skill-review.diff`](examples/skill-review.diff)) and ran the skill against it:

```bash
claude -p "/code-review main" --allowedTools "Skill Read Grep Glob Bash" --output-format json
```

Result: 29 s wall time, 23,836 ms reported, 4 turns. The skill invoked its script and returned **Request changes**, catching:

- `null` JSON bodies still crash `POST` and `PUT` with 500 instead of 400.
- Whitespace-only titles (`"   "`) are accepted on both endpoints.
- `priority` is not validated on create; e.g. `42` is stored.
- Missing tests for non-string titles, `PUT` validation, whitespace, and `null` bodies.

Example excerpt from that output:

```text
## Blocking

- `src/routes/tasks.js:9` — `body.title` throws when the JSON body is `null`, so `POST /tasks` with body `null` returns 500 instead of 400.
- `src/routes/tasks.js:9` and `src/routes/tasks.js:31` — whitespace-only titles are accepted. `"   "` passes the non-empty check, so `POST` returns 201 and `PUT` returns 200.
- `src/routes/tasks.js:15` — `priority` is not validated on create, so any value is stored. `POST {"title":"x","priority":42}` → 201 with `priority: 42`.

## Verdict

Request changes: the new validation still lets a `null` body return 500, accepts blank titles, and is tested only for one `POST` case.
```

Full output: [`examples/skill-review-output.md`](examples/skill-review-output.md). The same skill was also run against both experiment branches as an independent quality check (see below).

Untracked-file handling was verified end-to-end too: with one uncommitted new file as the only change, the script listed it under **Untracked files** (and excluded a temporary ignored `.env`), and `/code-review` reviewed that file and caught its inverted validation condition. A separate check confirmed that an ignored-file-only working tree is not reported as a change.

## 2. MCP server: GitHub (remote, read-only)

**Config:** [`.mcp.json`](.mcp.json) at the project root (project scope — shared with anyone who clones the repo):

```json
{
  "mcpServers": {
    "github": {
      "type": "http",
      "url": "https://api.githubcopilot.com/mcp/",
      "headers": {
        "Authorization": "Bearer ${GITHUB_PAT}",
        "X-MCP-Readonly": "true",
        "X-MCP-Toolsets": "repos,issues"
      }
    }
  }
}
```

**Why this server:** it is GitHub's official hosted MCP server, needs no local runtime or Docker, and the read-only header plus the `repos,issues` toolsets keep the tool surface small. The token itself is **not** in the file — `${GITHUB_PAT}` is expanded from the environment at connect time. Use a fine-grained, read-only token scoped to the repo(s) you need.

**Setup**

```powershell
# PowerShell
$env:GITHUB_PAT = "<your read-only GitHub token>"
claude
```

```bash
# bash
export GITHUB_PAT="<your read-only GitHub token>"
claude
```

On the first interactive session, approve the project-scoped `github` server when prompted (or check inside the session with `/mcp`). `claude mcp get github` shows `Pending approval` until that interactive approval has happened for the workspace.

**Connection check and tool test**

I ran a headless session (which, per Claude Code docs, loads project-scoped MCP servers without the interactive approval prompt) and captured the init event from `--output-format stream-json`:

```text
server=github status=connected
```

Then I asked Claude to call the MCP tool and read `CLAUDE.md` from the repository:

```bash
claude -p "Use the github MCP server tool get_file_contents to read CLAUDE.md from the repository tirthdhamsania07/claude-certification-w3-skill-and-mcp-server ..." \
  --allowedTools "mcp__github__get_file_contents" \
  --output-format json
```

- 15.5 s reported, 4 turns, `is_error=false`.
- Tool called: **`mcp__github__get_file_contents`**
- Arguments: `owner=tirthdhamsania07`, `repo=claude-certification-w3-skill-and-mcp-server`, `path=CLAUDE.md`
- Result excerpt: returned the file from the default branch (commit `6419f5a`), beginning `# Task API (Day 18 lab)` and the project/commands sections.

**Security**

- No token is committed. `.mcp.json` only references `${GITHUB_PAT}`.
- `.gitignore` excludes `.env`, `.env.*`, `.claude/settings.local.json`, and `node_modules/`.
- `X-MCP-Readonly: true` makes the server expose read tools only.
- If `GITHUB_PAT` is unset, the header expands to an empty bearer token and the server fails auth — set it in your shell before starting Claude Code.

## 3. Plan mode vs direct execution

**Task (identical prompt for both):** add input validation to `POST /tasks` and `PUT /tasks/:id` — title rules (required/non-empty after trim, max 100 chars, trimmed before save), priority enum (`low|medium|high`, default `medium`), boolean `done`, reject unknown fields and non-object bodies, return 400 `{ "error": "Validation failed", "fields": {...} }` without changing stored data, keep valid behaviour, add tests, pass `npm test`. Exact prompt: [`examples/validation-task.md`](examples/validation-task.md).

**Method:** same baseline commit on `main` (`6b67ba2`), fresh branch and session per mode, same model and tool permissions, Claude Code 2.1.358, headless (`claude -p --output-format json`) on Windows. Wall-clock time measured with a stopwatch; Claude's own `duration_ms` and turn count recorded from the JSON output. In plan mode, approval was simulated by resuming the same session with `--permission-mode acceptEdits` (the plan phase itself made no edits). Results were verified by running `npm test` myself, and both branches were reviewed with the `/code-review` skill. One run per mode — treat timings as indicative, not a benchmark.

| | Plan mode (`exp/plan-mode`) | Direct execution (`exp/direct`) |
|---|---|---|
| What it did first | Explored the code and produced a written, step-by-step plan (no edits, 9 turns) | Started editing immediately; no plan presented |
| Plan phase | 28.5 s wall · 24,460 ms · 9 turns | — |
| Implementation phase | 48.3 s wall · 44,238 ms · 9 turns | 47.1 s wall · 42,945 ms · 10 turns |
| **Total time** | **76.8 s wall · 68,698 ms · 18 turns** | **47.1 s wall · 42,945 ms · 10 turns** |
| Files changed | `README.md`, `src/routes/tasks.js`, new `src/validation.js` (63 lines), new `test/validation.test.js` (293 lines) | `README.md`, `src/routes/tasks.js`, new `src/validation.js` (99 lines), `test/app.test.js` (+182 lines) |
| Diff size | +387 / −7 | +294 / −7 |
| Tests | **43 passed** (9 existing + 34 new, new test file) | **30 passed** (9 existing + 21 new, appended to existing test file) |
| Decisions surfaced before coding | Yes: `done` on create rejected, `priority: null` rejected, 404-before-validation on PUT, Unicode code-point length, `__proto__` key handling | Made while coding: same main rules; unknown-field errors name the key; empty `PUT {}` accepted; code-point length |
| `/code-review` verdict | **Approve** — no blocking issues; missing small PUT boundary tests; no nits | **Approve** — no blocking issues; missing boundary tests (title padding, 100/101-emoji, `done` on POST); nit: extra fields now return 400 |
| Review duration | 21.8 s · 17,811 ms · 3 turns | 28.0 s · 23,906 ms · 5 turns |

*These are single-run wall-clock measurements from one machine, not a benchmark — treat them as indicative.*

Full write-ups: [`examples/plan-mode.md`](examples/plan-mode.md) and [`examples/direct-execution.md`](examples/direct-execution.md).

### What I observed

- **Direct execution was faster here.** 47.1 s vs 76.8 s for plan mode — plan mode took about 30 s (≈63%) longer and used 8 more turns. The prompt was precisely specified and the codebase was tiny, so there was little for the planning phase to discover.
- **Plan mode produced the slightly stronger result.** The plan branch has a shorter validation module (63 vs 99 added lines), a separate test file with fresh app state per test, more tests (34 vs 21 new), fuller README documentation, and its plan had already flagged edge cases (`__proto__` keys, Unicode length counting, PUT 404-before-validation, `done` on create) before any code was written. Its independent review found fewer missing-test gaps.
- **Direct was still good enough.** It passed all tests, handled the same key edge cases, and the code review approved it; its main gaps were boundary tests.
- **Plan mode's real value is reviewability.** Because the plan lists rules, files, and judgment calls before code exists, you can reject or correct decisions cheaply (for example, changing the 404-before-validation order or the `priority: null` behaviour) instead of reviewing them after implementation.

### Which I would use when

- **Plan mode** when the change spans multiple files or teams, the requirements are ambiguous or have trade-offs, behaviour changes need sign-off, or the codebase is unfamiliar. The plan is a cheap review checkpoint and the plan text doubles as documentation.
- **Direct execution** when the task is small, well-specified, low blast radius, and easy to verify with tests — like this validation task.
- **For this exact task:** direct execution is what I would use day-to-day, since the spec was complete and tests gave a safety net. If the validation contract needed agreement from someone else first, I would use plan mode.

### Final reference implementation (`final` branch)

- Based on the plan-mode implementation; API behaviour is unchanged.
- `src/validation.js`: one `isCreate` flag replaces the two-option configuration, a redundant `allowed.includes('priority')` check is gone, and a short comment explains why errors use a `Map` (keys like `__proto__`).
- `test/validation.test.js`: adds the boundary tests flagged in the reviews — PUT title of exactly 100 characters, each valid PUT priority, PUT `title: null`, PUT `priority: null`, and a POST title made only of tabs/newlines. **48 tests pass** (9 baseline + 39 new).
- `/code-review main` on this branch: **Approve** — no blocking issues, no missing tests, one nit (the `medium` priority default is set in both `src/routes/tasks.js` and `src/store.js`; harmless).
- These are post-experiment cleanups. The timings and comparison above still come from the frozen `exp/plan-mode` (`e657dda`) and `exp/direct` (`02ed0cf`) runs.

## DSR summary (Day 18, Fri 1 Jan)

- Built and tested a project skill, `.claude/skills/code-review`, with its own diff/test context script; `/code-review` caught seeded validation bugs and returned `Request changes` (evidence in `examples/skill-review-output.md`).
- Configured the official GitHub remote MCP server in `.mcp.json` at project scope, read-only, using `${GITHUB_PAT}`; verified `github` connects and called `mcp__github__get_file_contents` successfully to read `CLAUDE.md`.
- Compared plan mode and direct execution on the same validation task: direct finished in 47.1 s (30 tests passing); plan mode took 76.8 s total across a 28.5 s plan phase and 48.3 s implementation (43 tests passing). Both branches passed and were approved by the `code-review` skill; plan mode was slower but more thorough, direct was faster for a clear, small task.
- Decision rule: plan mode for multi-file, ambiguous, or high-impact changes; direct execution for small, well-specified, test-covered changes.
- No secrets committed; `.mcp.json` references the token through an environment variable.

## Docs referenced

- Claude Code skills: https://code.claude.com/docs/en/skills
- Claude Code MCP: https://code.claude.com/docs/en/mcp
- Permission modes / plan mode: https://code.claude.com/docs/en/permission-modes
- GitHub MCP server: https://github.com/github/github-mcp-server
