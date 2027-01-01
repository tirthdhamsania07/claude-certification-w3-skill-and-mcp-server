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

The baseline stores tasks in memory and does not validate request bodies yet.
