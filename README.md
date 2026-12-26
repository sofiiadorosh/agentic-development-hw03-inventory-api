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

| Script                                                     | What it does                                                          |
| ---------------------------------------------------------- | --------------------------------------------------------------------- |
| `npm run dev`                                              | Start the server with reload on change                                |
| `npm run build`                                            | Compile to `dist/`                                                    |
| `npm start`                                                | Run the compiled server                                               |
| `npm test`                                                 | Run the test suite once                                               |
| `npm run typecheck`                                        | Type-check without emitting                                           |
| `npm run lint`                                             | Lint with ESLint                                                      |
| `npm run format`                                           | Format with Prettier                                                  |
| `npm run db:generate`                                      | Generate a SQL migration from `src/db/schema.ts`                      |
| `npm run employee:create -- --email <email> --name <name>` | Create an Employee with the compiled build (prompts for the password) |

## Database migrations

Tables are defined in `src/db/schema.ts`. After changing it, run `npm run db:generate` and commit the generated files in `drizzle/`. Pending migrations are applied automatically when the server starts, and on the in-memory database each test creates.

## Creating an Employee

There is no public sign-up. To create the first Employee, run this on the server:

```sh
npm run build      # once, if dist/ is not there yet
npm run employee:create -- --email olena@shop.com --name "Olena"
```

Like `npm start`, the script runs the compiled code in `dist/` with plain `node`, so it works on a server installed without dev dependencies.

The script asks for the password at a `Password:` prompt without echoing it, so the password never shows up in your shell history. It uses the same `DATABASE_PATH` as the server and applies pending migrations first.

- The email is stored in lowercase and must not already be in use, in any letter case.
- The name must not be empty.
- The password must be at least 8 characters. Only a salted `scrypt` hash is stored.

On success it prints the new Employee's id, email and name and exits `0`. On invalid input or a duplicate email it prints the reason and exits `1`.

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
  auth/           # password hashing (login and sessions to follow)
  employees/      # employee creation module and the employee:create CLI
drizzle/          # generated SQL migrations
```

New features go in their own folder under `src/` (for example `src/products/`).
