# Task API — Day 18 lab starter

A tiny zero-dependency Node.js JSON API used as the baseline for the Day 18 Claude Code lab (skill, MCP server, and plan mode vs direct execution).

## Run

```bash
npm test
npm start
```

## Endpoints

- `GET /health`
- `GET /tasks`
- `POST /tasks` — body: `{ "title": string, "priority"?: "low" | "medium" | "high" }`
- `GET /tasks/:id`
- `PUT /tasks/:id` — body: any of `title`, `priority`, `done`

## Validation

Both `POST /tasks` and `PUT /tasks/:id` validate the body before changing anything:

- `title` is required on create. When provided, it is trimmed and must be a non-empty string of at most 100 characters (counted as Unicode characters).
- `priority` must be `low`, `medium` or `high`. It defaults to `medium` on create.
- `done` (update only) must be a boolean.
- Unknown fields are rejected.
- The body must be a JSON object.

Invalid input returns HTTP 400 and leaves stored data unchanged:

```json
{ "error": "Validation failed", "fields": { "title": "must not be empty" } }
```

A `PUT` to an unknown id returns 404 before the body is checked.

The tasks are stored in memory only.
