# Server-side sessions with opaque bearer tokens

Employees authenticate with an opaque random token sent as `Authorization: Bearer <token>`. Each token identifies a Session row stored in SQLite, which holds only the token's SHA-256 hash and has a fixed lifetime from login. We chose this over JWT because logout must revoke access immediately: with JWT that needs a server-side denylist, which is a session table anyway. We chose it over cookie sessions because the clients are API clients, not browsers, and bearer tokens avoid CSRF handling.

## Consequences

- Every authenticated request reads the session table. This is acceptable at a small shop's scale on a local SQLite file.
- A leaked database does not reveal usable tokens, because only hashes are stored.
- Employees are not created through public self-registration: the first one is created by a CLI script, and later ones by an authenticated Employee. Only `GET /health` and login are public.
