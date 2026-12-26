# 01: Create the first Employee from the command line

Status: ready-for-agent

**Blocked by:** None (can start immediately)

**Spec:** `.scratch/auth/spec.md`

**What to build:** The shop owner can create an Employee on the server by running `npm run employee:create -- --email <email> --name <name>`. The script prompts for the password at the terminal, so the password never appears in shell history, and writes the Employee to the same database file the server uses (`DATABASE_PATH`, migrations applied). It prints the created Employee (id, email, name), or a clear error and a non-zero exit code when the input is invalid or the email is already in use.

This ticket also introduces the shared employee creation module that `POST /employees` will reuse later. The module validates input, stores the email in lowercase, hashes the password with `scrypt` and a random salt, and reports "email already in use" as a distinct outcome.

- [ ] An `employees` table (id, email unique and lowercased, name, password hash, created at) exists through a generated Drizzle migration
- [ ] One employee creation module validates input (valid email, non-empty name, password of at least 8 characters), normalises the email to lowercase and stores only a salted `scrypt` hash of the password
- [ ] Creating an Employee whose email differs only in case from an existing one is reported as "email already in use"
- [ ] `npm run employee:create` reads `--email` and `--name` from its arguments and the password from a terminal prompt
- [ ] The script entry point is a thin wrapper around a function that receives the database, the arguments, a password reader and an output stream
- [ ] On success the script prints the created Employee and exits 0. On invalid input or a duplicate email it prints the reason and exits non-zero
- [ ] Tests call the CLI function with an in-memory database, a stubbed password reader and captured output, covering success, duplicate email (including different case) and invalid input
- [ ] The README documents the new script
