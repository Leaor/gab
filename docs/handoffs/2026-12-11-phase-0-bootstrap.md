# Phase 0 bootstrap

- Date: 2026-12-11
- Who: Claude session
- Branch: `claude/sharp-lamport-20pcxt` Issue: Phase 0 milestone Pull request: none yet

## Done

- Monorepo, domain model, database schema with row-level security, approval queue, automation
  control plane, audit log and public quote intake.
- Encrypted backup, restore and recovery scripts with a drill.
- CI, security scans, and deploy and backup workflows (the last two have never run).
- Project memory files, runbooks, the setup checklist, eleven agent definitions, five skills.
- Skeletons of the command centre and the website engine.
- GitHub: 24 labels, 8 milestones (one per phase) and issues #1 to #46.

## In progress (and exactly where it stops)

Nothing is half-written. Phase 1 has not been started.

## Next step

Issue #19: sign-in with MFA against a local Supabase stack. Docker works in the cloud environment,
so the stack can run there. Then #18 and #20.

## Verified how

- `pnpm verify`: format, lint, type check, 242 tests across four packages, both production builds.
- Database suite on PostgreSQL 16 with the shim (127 pass, 1 skipped) and on the Supabase Postgres
  17 image with Supabase Auth's real schema, migrations applied as the non-superuser `postgres`
  role (128 pass).
- Backup drill on PostgreSQL 16, and on Supabase 17 with a stock PostgreSQL 17 scratch server:
  backup, encrypt, decrypt, scratch restore, refusal of a target on a different schema version,
  recovery into a freshly migrated database.
- Both apps started as production builds with no configuration and checked by hand.

Not verified: anything on hosted Supabase, Vercel, Cloudflare, Resend or Google; sign-in against
real Supabase Auth; the deploy and scheduled backup workflows.

## Watch out for

- The repository was private when this session began and public when checked later the same day.
  No setting was changed by this session. Setup checklist item 1.0 asks the partners to confirm.
- An agent holding the service-role key is refused publishing, launching, spending and access
  changes by the database, but only when its session sets `app.agent_key`. What an agent may
  **read** is not limited by the database yet (issue #45, decision D-021). Do not switch a
  workflow on before that is done.
- `main` does not exist. This branch is the default branch, so Dependabot opens pull requests
  against it.
- A newer `pg_dump` than the server produces backups an older server cannot restore. CI found
  this; the scripts now check versions first.
- For a hostname with no published site the website engine's `/` returns 404 with an empty body
  until JavaScript runs.
- Test quote requests are flagged with `is_test`, but nothing clears them yet, and the website's
  server must set the flag itself, never take it from the visitor (issues #31 and #41).
