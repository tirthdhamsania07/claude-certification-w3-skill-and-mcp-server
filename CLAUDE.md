# Task API (Day 18 lab)

Small zero-dependency Node.js JSON API used for the Claude Code skill and plan-vs-direct exercises.

## Commands

- `npm test` — run all tests with the built-in Node test runner
- `npm start` — start the API on http://localhost:3000 (override with `PORT`)

## Conventions

- ES modules only; no third-party dependencies.
- Route handling lives in `src/routes/`, data storage in `src/store.js`.
- Every response is JSON. Use accurate HTTP status codes (201 for create, 400 for invalid input, 404 for missing resources).
- Every behaviour change needs tests in `test/`.
- Never commit secrets or machine-local settings.
