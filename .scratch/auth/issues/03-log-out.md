# 03: Log out

Status: ready-for-agent

**Blocked by:** 02-sign-in-and-default-deny

**Spec:** `.scratch/auth/spec.md`

**What to build:** A signed-in Employee can end their current Session with `POST /auth/logout`. After that, the token is rejected everywhere. Other Sessions of the same Employee, on other devices, keep working.

- [ ] `POST /auth/logout` with a valid token returns `204` with no body and deletes only that Session
- [ ] After logout, the same token gets `401 { "error": "Unauthorized" }` on `GET /auth/me` and on a second logout
- [ ] Another Session of the same Employee still works after the first one logs out
- [ ] `POST /auth/logout` without a valid token returns `401`
- [ ] HTTP tests through `createApp` cover all of the above
- [ ] The README documents the endpoint
