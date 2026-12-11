# Handoff

The current state of the project, for whoever picks it up next: either partner or an AI session.
Keep this file short and true. Update it in the same pull request as the work it describes.

Session-by-session notes live in [docs/handoffs/](docs/handoffs/), one file per session, so two
people working at once never edit the same file.

_Last updated: 2026-12-11_

## Where things stand

**Phase 0 (infrastructure) is built and tested locally and in CI. Nothing is deployed and no outside
service is connected.**

Working and covered by automated tests:

- The domain model (`packages/core`): roles, permissions, lead pipeline, service catalogue,
  onboarding rules, quote-request validation, approval types, agents, workflows.
- The database (`supabase/migrations`): 59 tables with row-level security on every one, the
  approval queue, the automation control plane, the audit log, public quote intake, and a rule that
  refuses publishing, launching, spending and access changes from any session acting for an agent.
  The suite in `packages/db/tests` signs in as thirteen users and checks isolation on every
  business-owned table. It passes on PostgreSQL 16 with a shim and on the real Supabase Postgres
  image with Supabase Auth's schema.
- Encrypted backup, restore and recovery (`scripts/backup`), rehearsed end to end on both databases.
- CI on GitHub Actions: format, lint, type check, tests, the Supabase job and the backup drill.

Present but only a skeleton:

- `apps/admin` (command centre): the shell with all seventeen sections as placeholders, a sign-in
  form, sign-out, session refresh, a `/setup` page that lists missing configuration, a health
  check, security headers and a per-request content security policy.
- `apps/sites` (website engine): resolves a business from the request hostname through
  `get_public_site` and renders a plain placeholder page from published data. No themes, page set,
  forms, sitemap or structured data yet.
- The eleven agents and five shared skills are defined in `.claude/`. All twenty-one workflows are
  registered and switched off.

Written but never run (no accounts yet): `deploy.yml`, `db-backup.yml`,
`scripts/deploy/vercel-deploy.sh`.

## App status

Both apps pass `pnpm verify` (lint, types, 29 and 23 unit tests, production build) and start with
no configuration. Checked by hand as production builds: health checks, the command centre's
redirects to `/setup`, its security headers, and the website engine's 404 for an unknown hostname.

Not verified, because no Supabase project or local Supabase stack was running:

- Sign-in, sign-out and session refresh against real Supabase Auth. They were exercised only
  against a local stand-in. Issue #19 covers this, with MFA enrolment, which is not built.
- `get_public_site` called through the Supabase API gateway from the website engine.

Known gap in the website engine: for a hostname with no published site, `/` answers 404 with the
right title and `noindex` but an empty HTML body until JavaScript runs. Other paths render the
neutral page as HTML. Settle it with the caching design in Phase 2 (issue #30).

## What is blocked on the partners

Everything in [docs/SETUP_CHECKLIST.md](docs/SETUP_CHECKLIST.md). The items that unblock the most:

1. Confirm whether this repository should be public. It was private when work began and was public
   when checked on 2026-12-11 (checklist 1.0).
2. Create the GitHub organization, move the repository into it, and add the second partner.
3. Create the two Supabase projects (staging and production).
4. Provide the real details of the first business to onboard.

## What to do next (not blocked)

Phase 1. Each is a GitHub issue; see [TASKS.md](TASKS.md).

1. #19 Sign-in, MFA enrolment and session handling in the command centre, tested against a local
   Supabase stack.
2. #18 Generated database types and a small query layer.
3. #20 Business list and business detail pages reading through row-level security.
4. #24 User and permission management; #22 the approval queue page.
5. #21 The onboarding wizard on top of `evaluateOnboarding` and the `onboarding_steps` table.

## Things to know before you start

- This session's notes: [docs/handoffs/2026-12-11-phase-0-bootstrap.md](docs/handoffs/2026-12-11-phase-0-bootstrap.md).

- The database tests need a local PostgreSQL: `pnpm db:local:start`.
- The backup scripts need PostgreSQL client tools of the same major version as the server: 16 for
  the local server, 17 for the Supabase image. They stop with a clear message otherwise.
- Dependabot is active because this branch is the default branch. Pull request #50 (a newer
  Supabase CLI action in `deploy.yml`) is open; decide it when the deploy workflow first runs
  (issue #7).
- Docker works in the Claude Code cloud environment. `bash scripts/db/supabase-postgres.sh start`
  gives you the real Supabase Postgres image; run the suite on it with
  `TEST_DATABASE_URL=postgresql://supabase_admin:postgres@127.0.0.1:54322/postgres DBN_TEST_SUPABASE=1 pnpm db:test`.
  The backup drill against it needs the PostgreSQL 17 client tools on your PATH.
- The migrations have not been applied to a hosted Supabase project. The API gateway, connection
  pooler, Storage and dashboard settings are untested.
- `main` does not exist yet. All work so far is on `claude/sharp-lamport-20pcxt`, which is also the
  repository's default branch for now. Creating `main` and protecting it is on the setup checklist.
- Reference data (roles, permissions, services, agents, workflows) is generated. While nothing is
  deployed, `gen:reference --initial` rewrites the two initial files. After the first deployment,
  run it without the flag so it writes a new migration.
- After changing agents, workflows or approval types, also run `pnpm --filter @dbn/db run gen:docs`
  and update the matching file in `.claude/agents`. A test fails if they drift.

## Known limits

- What an agent may read is not yet enforced by the database (issue #45). No workflow is switched
  on before that is done.
- File storage has no buckets or policies (issue #17) and is not backed up (issue #46).
- Enforced branch protection is not configured. The rules in `CONTRIBUTING.md` are followed by
  convention until it is.

## Open questions for the partners

- Which business is first, and is its operating location staffed during its stated hours?
- A neutral domain for the platform itself (command centre and staging sites).
- Who is the second owner account? Both partners should hold the owner role.
- Should a business launch need approval from a partner other than the one who submitted it?
