# Contributing

How the two partners and the AI agents work in this repository without stepping on each other.

## Setting up

Requirements: Node 22, pnpm 10, PostgreSQL 16 (for the database tests), `age` (for backup drills).

```bash
pnpm install
```

```bash
pnpm db:local:start
```

```bash
pnpm verify
```

Claude Code cloud sessions have all of this already. See
[docs/runbooks/partner-onboarding.md](docs/runbooks/partner-onboarding.md) for accounts and access.

## The workflow

1. **Pick an issue.** Active work is tracked in GitHub Issues. Assign yourself and add the
   `in-progress` label before you start. No issue for what you want to do? Create one first.
2. **Branch.** From the latest `main`:
   - people: `<your-name>/<short-topic>`
   - Claude sessions: `claude/<short-topic>` (cloud sessions are given a branch automatically)
3. **Work in small commits.** Write the test first where it is practical.
4. **Run `pnpm verify`.** It is what CI runs.
5. **Open a pull request** that says what changed, why, and how you checked it. Link the issue.
6. **Review.** The other partner reviews. CI must be green. Changes to migrations, workflows,
   roles or permissions deserve a careful read from both partners.
7. **Merge** with a squash. Delete the branch.
8. **Update project memory** in the same pull request: `HANDOFF.md` if the state changed,
   `DECISIONS.md` for decisions, `CHANGELOG.md` for visible changes.

Two sessions at once is normal. They stay out of each other's way because each has its own branch
and its own issue, handoff notes are one file per session, and migrations are separate timestamped
files.

If you must stop midway, push your branch and leave a note in `docs/handoffs/` (the `handoff`
skill does this).

## Commit messages

Conventional style: `feat: …`, `fix: …`, `docs: …`, `test: …`, `chore: …`, `ci: …`. Say what changed
and why in plain language. No secrets, no customer details.

## Database changes

- Every schema change is a **new** file in `supabase/migrations`, named
  `YYYYMMDDHHMMSS_short_description.sql`. Never edit a migration that has merged.
- Every table gets row-level security in the same migration, through the helpers:
  `private.enable_tenant_rls`, `private.enable_portfolio_rls` or `private.enable_reference_rls`.
- Every business-owned table has `business_id`, the `(id, business_id)` unique key if other tables
  reference it, the `prevent_business_id_change` trigger and the audit trigger.
- Add a row for the new table to the test fixtures so the isolation suite covers it. The schema
  tests fail if a table has no policies or is missing from the fixtures.
- Functions that run with the definer's rights pin `search_path` and live in `private` or `authz`
  unless the API needs them.
- Nothing is granted to `anon` without both partners agreeing.

The `new-migration` skill walks through this.

## Changing roles, permissions, services, agents or workflows

Edit `packages/core`, then run:

```bash
pnpm --filter @dbn/db run gen:reference
```

Commit the generated migration with the change. Agents must never gain a permission that publishes,
deploys, approves, spends, changes access or changes settings; a test enforces this.

## Code conventions

- TypeScript strict mode. No `any` without a comment explaining why.
- Validate anything that crosses a boundary (forms, API routes, webhooks) with a Zod schema from
  `packages/core`.
- The command centre reads and writes as the signed-in user. Do not reach for the service-role key
  to make a query work; fix the policy or the permission instead.
- The website engine never imports the service-role key.
- Shared rules go in `packages/core`, not copied into an app.
- Format with Prettier (`pnpm format`); lint with ESLint (`pnpm lint`).

## Content and SEO conventions

- Write for the customer first. Every page must be useful to someone who is deciding whether to
  hire this business.
- Only describe services a business actually performs and areas it actually serves.
- No near-duplicate pages that differ only by a place name. A location page needs something real
  to say about working there: permits, typical building stock, access, completed jobs.
- Claims (licensed, insured, years in business, review counts) must be true and supportable.
- Photos are the business's own work, or clearly licensed.

## What needs a partner's approval

Production deployments, anything published, Google Business Profile changes, customer messages,
advertising, purchases, domain changes, access changes, business launches. Use the approval queue,
or an "Approval request" issue until the queue has a screen.
