# Inventory API

Inventory tracking API for a small shop. This is the project skeleton: an Express server with a SQLite database (via Drizzle), automated tests and a health check. No business endpoints yet.

## Stack

- Node.js 24, TypeScript (ESM, strict)
- Express 5
- Drizzle ORM with SQLite (`better-sqlite3`), stored in a file
- Vitest + supertest
- ESLint + Prettier

## Getting started

```sh
nvm use            # Node 24, see .nvmrc
npm install
cp .env.example .env
npm run dev
curl http://localhost:3000/health
```

## Configuration

Environment variables, read from `.env` if it exists:

| Variable        | Default               | Description                      |
| --------------- | --------------------- | -------------------------------- |
| `PORT`          | `3000`                | HTTP port                        |
| `DATABASE_PATH` | `./data/inventory.db` | Path to the SQLite database file |

## Scripts

| Script                | What it does                                     |
| --------------------- | ------------------------------------------------ |
| `npm run dev`         | Start the server with reload on change           |
| `npm run build`       | Compile to `dist/`                               |
| `npm start`           | Run the compiled server                          |
| `npm test`            | Run the test suite once                          |
| `npm run typecheck`   | Type-check without emitting                      |
| `npm run lint`        | Lint with ESLint                                 |
| `npm run format`      | Format with Prettier                             |
| `npm run db:generate` | Generate a SQL migration from `src/db/schema.ts` |

## Database migrations

Tables are defined in `src/db/schema.ts`. After changing it, run `npm run db:generate` and commit the generated files in `drizzle/`. Pending migrations are applied automatically when the server starts, and on the in-memory database each test creates.

## Endpoints

### `GET /health`

Checks that the server is running and the database answers a query.

- `200 { "status": "ok", "database": "ok" }`
- `503 { "status": "error", "database": "error" }` when the database is unreachable

Unknown routes respond `404 { "error": "Not Found" }`.

## Project structure

```
src/
  app.ts          # createApp({ db }): Express app without listening
  server.ts       # entry point: config, database, listen, graceful shutdown
  config.ts       # environment variables, validated with zod
  db/             # database client and Drizzle schema
  health/         # GET /health
drizzle/          # generated SQL migrations
```

New features go in their own folder under `src/` (for example `src/products/`).
