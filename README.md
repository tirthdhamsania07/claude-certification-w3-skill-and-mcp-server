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

Tasks are stored in memory. `POST /tasks` and `PUT /tasks/:id` validate request bodies: `title` is required on create and must be a non-empty string of at most 100 characters (trimmed before saving); `priority` defaults to `medium` on create; `done` must be a boolean; unknown fields are rejected. Invalid input returns HTTP 400 with `{ "error": "Validation failed", "fields": { "<field>": "<message>" } }` and leaves stored data unchanged.
