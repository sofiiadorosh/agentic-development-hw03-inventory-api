## Agent skills

### Issue tracker

Issues live as local markdown files under `.scratch/<feature>/`. See `docs/agents/issue-tracker.md`.

### Triage labels

The five canonical triage labels plus a repo-specific `done`, recorded on a `Status:` line in each issue file. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## Ticket workflow

A ticket is a file at `.scratch/<feature>/issues/<NN>-<slug>.md`. Its ID is the file name without the extension, e.g. `01-register`.

1. **After implementing a ticket, stop and wait for the user's review.** Don't change its `Status:` to `done`, and don't push.
2. **Mark a ticket done only when the user explicitly says the review passed.** Then, in this order:
   1. Commit all of the ticket's uncommitted changes.
   2. Set `Status: done` in the ticket's markdown file and commit that change on its own.
   3. Push the commits.

### Completed features

A feature is completed when every ticket in `.scratch/<feature>/issues/` has `Status: done`. Don't read a completed feature's `spec.md` or tickets: the code, `GLOSSARY.md` and `docs/adr/` already record what it built. Open them only if the user asks you to.

### Commit messages

- Write them in English, in the [Conventional Commits](https://www.conventionalcommits.org/) format: `<type>(<scope>): <description>`.
- In every commit for a ticket, put the ticket ID in the scope:
  - `feat(01-register): add user registration endpoint`
  - `test(01-register): cover duplicate email case`
  - `chore(01-register): mark ticket as done`
