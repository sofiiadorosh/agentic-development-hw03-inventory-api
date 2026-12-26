# Spec: Employee authentication

Status: ready-for-agent

## Problem Statement

The Inventory API is about to get business endpoints (products, stock movements), but right now anyone who can reach the server can call any endpoint. The shop needs every request that reads or changes inventory to come from a known Employee, and it needs to be able to cut off access when an Employee signs out. Without this, adding inventory endpoints would expose the warehouse's data and let anyone change stock levels.

## Solution

Employees sign in with their email and password and receive a token that identifies a new Session. They send that token with every request. The token stops working when the Employee logs out or when the Session expires, after a fixed number of hours (8 by default). Without a valid token, only the health check and login are available. Every other endpoint, including all future ones, is closed by default.

There is no public self-registration. The first Employee is created with a command-line script on the server, and any signed-in Employee can then add other Employees through the API.

## User Stories

1. As an Employee, I want to sign in with my email and password, so that I can use the inventory API.
2. As an Employee, I want my email to be matched regardless of letter case, so that typing `Olena@Shop.com` or `olena@shop.com` both work.
3. As an Employee, I want a login to give me a token and the time it expires, so that my client knows when I will need to sign in again.
4. As an Employee, I want the login response to include my id, email and name, so that my client can show who is signed in without an extra request.
5. As an Employee, I want a wrong password and an unknown email to produce the same error, so that nobody can find out which emails have accounts.
6. As an Employee, I want a malformed login request (missing fields, not an email) to be rejected with a clear validation error, so that I can fix my client.
7. As an Employee, I want to send my token as a bearer token on every request, so that the API knows who I am.
8. As an Employee, I want to ask the API who I am, so that my client can check whether my token is still valid.
9. As an Employee, I want to log out, so that my token cannot be used any more, for example on a shared warehouse scanner.
10. As an Employee, I want logging out to end only my current Session, so that signing out on the scanner does not sign me out on my laptop.
11. As an Employee, I want to be signed in on several devices at once, so that I can use the scanner and the office computer during the same shift.
12. As an Employee, I want my Session to last a full shift (8 hours by default), so that I am not asked to sign in again in the middle of work.
13. As an Employee, I want a request with an expired token to be rejected with 401, so that my client knows to send me back to login.
14. As an Employee, I want a request with a token that was never issued, or that has already been logged out, to be rejected with 401, so that a stolen or old token is useless.
15. As an Employee, I want to add a new colleague with their email, name and an initial password, so that new staff can start using the API.
16. As an Employee, I want adding a colleague with an email that is already in use to fail with a clear conflict error, so that we never end up with two accounts for the same email.
17. As an Employee, I want adding a colleague with invalid data (bad email, password shorter than 8 characters, empty name) to fail with a validation error, so that accounts are always well-formed.
18. As an Employee, I want the newly created colleague to be able to sign in at once, so that onboarding takes one step.
19. As the shop owner setting up the server, I want to create the first Employee with a command-line script, so that there is someone who can sign in before any account exists.
20. As the shop owner, I want the script to ask for the password at the terminal instead of taking it as an argument, so that the password does not end up in my shell history.
21. As the shop owner, I want the script to refuse an email that is already in use or invalid input, and say why, so that I don't create broken or duplicate accounts.
22. As the shop owner, I want the script to work against the same database file as the server, so that the Employee it creates can sign in through the API.
23. As the shop owner, I want to configure how long a Session lasts with an environment variable, so that I can match it to our shift length.
24. As the shop owner, I want passwords to be stored only as salted hashes, so that a copy of the database does not reveal anyone's password.
25. As the shop owner, I want tokens to be stored only as hashes, so that a copy of the database cannot be used to take over Sessions.
26. As the shop owner, I want nobody to be able to create an account without being signed in, so that strangers cannot give themselves access to the warehouse.
27. As an anonymous client, I want `GET /health` to stay available without a token, so that monitoring keeps working.
28. As an anonymous client, I want any route other than health and login, existing or not, to answer 401, so that the API reveals nothing about itself without a token.
29. As an Employee, I want an unknown route to answer 404 when I am signed in, so that I can tell a typo from a permission problem.
30. As a developer adding a new endpoint, I want it to require authentication without me doing anything, so that I cannot forget to protect it.
31. As a developer, I want handlers behind authentication to have access to the current Employee, so that later features can record who did what.

## Implementation Decisions

- **Mechanism**, per ADR-0001: an opaque random token (32 bytes, base64url) sent as `Authorization: Bearer <token>`. Each token identifies a Session row that stores only the SHA-256 hash of the token, the Employee it belongs to, when it was created and when it expires. No JWT, no cookies.
- **Session lifetime** is fixed from login: `expiresAt = login time + SESSION_TTL_HOURS` (default 8). Requests do not extend it. A Session whose `expiresAt` has passed is treated as missing and its row is deleted when it is looked up. There is no background cleanup job.
- **Concurrent Sessions** are allowed: each successful login creates a new Session and leaves the others in place.
- **Logout** deletes only the Session whose token came with the request.
- **Passwords** are hashed with `scrypt` from `node:crypto` with a random salt per password, and compared in constant time. Minimum length is 8 characters. No new dependencies.
- **Schema changes**: two tables, created through a generated Drizzle migration.
  - `employees`: id, email (unique, stored lowercased), name, password hash, created at.
  - `sessions`: id, token hash (unique), employee id (foreign key to employees), created at, expires at.
- **Default-deny routing**: the app mounts the public routers (health, login) first, then a global authentication middleware, then every other router, then the 404 handler. Anything mounted after the middleware, including the 404 handler, requires a valid Session. So an unknown route answers 401 without a token and 404 with one. The middleware attaches the current Employee (id, email, name) to the request for downstream handlers.
- **Configuration**: a new environment variable `SESSION_TTL_HOURS`, a positive number with default 8, validated with zod alongside the existing ones and documented in `.env.example` and the README.
- **App dependencies**: `createApp` receives `sessionTtlHours` and an optional clock `now: () => Date` (default: the current time) in addition to `db`. The server passes the configured TTL. Tests pass their own clock.
- **Employee creation** is one module, used by both `POST /employees` and the CLI script. It validates input, normalises the email to lowercase, hashes the password, and reports "email already in use" as a distinct outcome.
- **CLI script** `npm run employee:create -- --email <email> --name <name>`: prompts for the password on stdin, uses `DATABASE_PATH` from the same config as the server, applies migrations like the server does, prints the created Employee or a clear error, and exits non-zero on failure. The script entry point is a thin wrapper around a function that receives the database, the arguments, a password reader and an output stream.
- **API contracts** (all bodies JSON; errors use the existing `{ "error": "..." }` shape):
  - `POST /auth/login` (public), body `{ email, password }`:
    - `200 { "token": string, "expiresAt": ISO-8601 string, "employee": { "id", "email", "name" } }`
    - `401 { "error": "Invalid email or password" }` for an unknown email or a wrong password.
    - `400 { "error": "Validation failed", "details": ... }` for a malformed body.
  - `POST /auth/logout` (authenticated): `204`, no body.
  - `GET /auth/me` (authenticated): `200 { "id", "email", "name" }`.
  - `POST /employees` (authenticated), body `{ email, name, password }`:
    - `201 { "id", "email", "name" }`
    - `409 { "error": "Email already in use" }`
    - `400 { "error": "Validation failed", "details": ... }`
  - Any authenticated route without a valid token (missing header, wrong scheme, unknown, logged-out or expired token): `401 { "error": "Unauthorized" }`.
- **Code layout** follows the README convention of one folder per feature: an `auth` feature (login, logout, me, middleware, sessions, password hashing) and an `employees` feature (employee creation, `POST /employees`, CLI).

## Testing Decisions

- Tests check external behaviour only: HTTP status codes and bodies, and whether a token works afterwards. They do not inspect table rows, hash formats or internal function calls.
- **Seam 1: HTTP via `createApp`.** Supertest against an app built on an in-memory database, the same as the existing health and unknown-route tests. Expiry is tested by passing a controllable `now` clock and advancing it past the TTL. This covers login (success, case-insensitive email, wrong password, unknown email, invalid body), `/auth/me`, logout (token stops working, other Sessions of the same Employee keep working), expiry (just before and after the TTL), malformed `Authorization` headers, `POST /employees` (success then login as the new Employee, duplicate email, validation errors, 401 without a token), and default-deny (`/health` is public, unknown route answers 401 without a token and 404 with one).
- Tests need a first Employee to sign in with. They create one through the shared employee creation module (or the CLI function), not by inserting rows directly.
- **Seam 2: the CLI function.** Called with an in-memory database, arguments, a stubbed password reader and a captured output stream. Assertions: the created Employee can then sign in through Seam 1; a duplicate email and invalid input produce an error message and a failure result.
- Password hashing and token generation get no unit tests of their own: the HTTP tests cover them.
- Prior art: `src/health/health.test.ts` and `src/app.test.ts`.

## Out of Scope

- Public self-registration.
- Roles and permissions: every Employee has the same access.
- Rate limiting or account lockout after failed logins.
- Changing or resetting passwords.
- Deactivating, editing, listing or deleting Employees.
- "Log out everywhere" or listing a person's active Sessions.
- Sliding or refreshable Sessions.
- Inventory endpoints themselves.

## Further Notes

- The existing test in `src/app.test.ts` that expects `404` for an unknown route without a token will change to expect `401`, and a new case will cover `404` with a valid token.
- Vocabulary follows `GLOSSARY.md`: **Employee** and **Session**. Avoid "user" and "worker".
- Architectural decision: `docs/adr/0001-server-side-sessions-with-opaque-bearer-tokens.md`.
