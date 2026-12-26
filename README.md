# Inventory API

Inventory tracking API for a small shop. An Express server with a SQLite database (via Drizzle), Employee sign-in with server-side Sessions, automated tests and a health check. No inventory endpoints yet.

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

| Variable            | Default               | Description                                                      |
| ------------------- | --------------------- | ---------------------------------------------------------------- |
| `PORT`              | `3000`                | HTTP port                                                        |
| `DATABASE_PATH`     | `./data/inventory.db` | Path to the SQLite database file                                 |
| `SESSION_TTL_HOURS` | `8`                   | How long a Session lasts after login, in hours (positive number) |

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

There is no public sign-up. The first Employee is created with a script on the server. After that, any signed-in Employee can add colleagues with [`POST /employees`](#post-employees).

To create the first Employee, run this on the server:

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

## Authentication

Every endpoint except `GET /health` and `POST /auth/login` requires a valid Session. Send the token from login with each request:

```
Authorization: Bearer <token>
```

A missing header, another scheme, or an unknown, logged-out or expired token gets `401 { "error": "Unauthorized" }`. This also applies to routes that don't exist: an unknown route answers `401` without a token and `404 { "error": "Not Found" }` with a valid one.

A Session lasts `SESSION_TTL_HOURS` (default 8) from login. Using it does not extend it. Each login creates a new Session and leaves the Employee's other Sessions working, so an Employee can be signed in on several devices at once. The database stores only the SHA-256 hash of each token.

New routers mounted in `createApp` after the `authenticate` middleware are protected automatically. Their handlers get the signed-in Employee with `currentEmployee(req)` and the id of the current Session with `currentSessionId(req)`, both from `src/auth/authenticate.ts`.

## Endpoints

Request and response bodies are JSON. Errors have the shape `{ "error": "..." }`.

### `GET /health` (public)

Checks that the server is running and the database answers a query.

- `200 { "status": "ok", "database": "ok" }`
- `503 { "status": "error", "database": "error" }` when the database is unreachable

### `POST /auth/login` (public)

Body: `{ "email": string, "password": string }`. The email is matched regardless of letter case.

- `200 { "token": string, "expiresAt": ISO-8601 string, "employee": { "id", "email", "name" } }`
- `401 { "error": "Invalid email or password" }` for an unknown email or a wrong password
- `400 { "error": "Validation failed", "details": ... }` for a malformed body

```sh
curl -X POST http://localhost:3000/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"olena@shop.com","password":"..."}'
```

### `GET /auth/me`

Returns the signed-in Employee.

- `200 { "id", "email", "name" }`

### `POST /auth/logout`

Ends the Session whose token came with the request. The Employee's other Sessions, for example on other devices, keep working.

- `204` with no body
- After logout the same token gets `401 { "error": "Unauthorized" }` everywhere, including a second logout

```sh
curl -X POST http://localhost:3000/auth/logout \
  -H 'Authorization: Bearer <token>'
```

### `POST /employees`

Adds an Employee. Only a signed-in Employee can do this: there is no public sign-up. The new Employee can sign in through `POST /auth/login` straight away.

Body: `{ "email": string, "name": string, "password": string }`. The same rules apply as for the `employee:create` script: the email is stored in lowercase, the name must not be empty, and the password must be at least 8 characters.

- `201 { "id", "email", "name" }`. The response never includes the password or its hash
- `409 { "error": "Email already in use" }` when the email is taken, in any letter case
- `400 { "error": "Validation failed", "details": ... }` for a malformed body
- `401 { "error": "Unauthorized" }` without a valid token. Nothing is created

```sh
curl -X POST http://localhost:3000/employees \
  -H 'Authorization: Bearer <token>' \
  -H 'Content-Type: application/json' \
  -d '{"email":"taras@shop.com","name":"Taras","password":"..."}'
```

## Project structure

```
src/
  app.ts          # createApp({ db, sessionTtlHours, now? }): Express app without listening
  server.ts       # entry point: config, database, listen, graceful shutdown
  config.ts       # environment variables, validated with zod
  db/             # database client and Drizzle schema
  health/         # GET /health
  auth/           # password hashing, credentials, Sessions, login, logout, /auth/me, authentication middleware
  employees/      # Employee shape, employee creation module, POST /employees and the employee:create CLI
  test/           # shared test helpers (not part of the build)
drizzle/          # generated SQL migrations
```

New features go in their own folder under `src/` (for example `src/products/`).
