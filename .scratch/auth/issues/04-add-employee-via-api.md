# 04: Add an Employee through the API

Status: ready-for-agent

**Blocked by:** 01-create-employee-cli, 02-sign-in-and-default-deny

**Spec:** `.scratch/auth/spec.md`

**What to build:** A signed-in Employee can add a colleague with `POST /employees { email, name, password }`. The new Employee can sign in straight away. Anonymous clients cannot create accounts. `POST /employees` uses the same employee creation module as the CLI.

- [ ] `POST /employees` with a valid token and valid body returns `201 { id, email, name }`, with the email lowercased
- [ ] The new Employee can sign in with the given password through `POST /auth/login`
- [ ] An email already in use, including one that differs only in case, returns `409 { "error": "Email already in use" }`
- [ ] Invalid input (bad email, empty name, password shorter than 8 characters, missing fields) returns `400 { "error": "Validation failed", "details": ... }`
- [ ] Without a valid token the endpoint returns `401` and creates nothing. Check this by attempting to sign in as the would-be Employee
- [ ] The response never includes the password or its hash
- [ ] HTTP tests through `createApp` cover all of the above
- [ ] The README documents the endpoint
