# 02: Sign in and default-deny access

Status: ready-for-agent

**Blocked by:** 01-create-employee-cli

**Spec:** `.scratch/auth/spec.md` · **ADR:** `docs/adr/0001-server-side-sessions-with-opaque-bearer-tokens.md`

**What to build:** An Employee created by the CLI can sign in with `POST /auth/login` and get a token for a new Session. With that token as `Authorization: Bearer <token>`, they can call `GET /auth/me` to see who they are. Every route except `GET /health` and `POST /auth/login` now requires a valid Session. This includes routes that don't exist yet and the 404 fallback, so new endpoints are protected by default. A Session lasts a fixed `SESSION_TTL_HOURS` (default 8) from login and then stops working. An Employee can have several Sessions at once.

- [ ] A `sessions` table (id, token hash unique, employee id, created at, expires at) exists through a generated Drizzle migration. Only the SHA-256 hash of the token is stored
- [ ] `POST /auth/login { email, password }` returns `200 { token, expiresAt, employee: { id, email, name } }`. The token is 32 random bytes, base64url-encoded. The email is matched case-insensitively
- [ ] Wrong password and unknown email both return `401 { "error": "Invalid email or password" }`. A malformed body returns `400 { "error": "Validation failed", "details": ... }`
- [ ] Each login creates a new Session. Earlier Sessions of the same Employee keep working
- [ ] `GET /auth/me` returns `200 { id, email, name }` for the current Employee
- [ ] A global authentication middleware sits after the public routers. Every route mounted after it, including the 404 handler, returns `401 { "error": "Unauthorized" }` for a missing header, a wrong scheme, or an unknown or expired token
- [ ] Authenticated handlers can read the current Employee from the request
- [ ] An unknown route returns `401` without a token and `404 { "error": "Not Found" }` with a valid one. The existing unknown-route test is updated accordingly
- [ ] `GET /health` still works without a token
- [ ] `SESSION_TTL_HOURS` (positive number, default 8) is validated in the config, passed by the server to `createApp` as `sessionTtlHours`, and documented in `.env.example` and the README
- [ ] `createApp` accepts an optional `now: () => Date` clock. The Session expiry time is computed from it, and an expired Session is rejected and its row deleted on lookup
- [ ] HTTP tests through `createApp` with an in-memory database and a controllable clock cover login success and failures, `/auth/me`, a token just before and just after expiry, malformed `Authorization` headers, concurrent Sessions, and the default-deny rule. Test Employees are created through the shared employee creation module
- [ ] The README documents the new endpoints and the authentication rule
