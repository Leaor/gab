# Architecture

How the platform is put together and why. Decisions and their trade-offs are recorded one by one in
[DECISIONS.md](DECISIONS.md); this file describes the result.

## The shape of the system

```
                         partners, staff                      the public
                               │                                  │
                               ▼                                  ▼
                    ┌─────────────────────┐          ┌─────────────────────────┐
                    │  apps/admin         │          │  apps/sites             │
                    │  command centre     │          │  website engine         │
                    │  (one deployment)   │          │  (one deployment, every │
                    │                     │          │   business domain)      │
                    └──────────┬──────────┘          └────────────┬────────────┘
                 signed-in user's own session            anon key only: three
                 (row-level security decides)            public functions
                               │                                  │
                               ▼                                  ▼
                    ┌──────────────────────────────────────────────────────────┐
                    │  Supabase: PostgreSQL + Auth + Storage                   │
                    │  every row carries business_id; RLS enforces isolation;  │
                    │  audit log; approval queue; automation control plane     │
                    └──────────────────────────────────────────────────────────┘
                               ▲                                  ▲
                               │                                  │
                    ┌──────────┴──────────┐          ┌────────────┴────────────┐
                    │  AI agents          │          │  GitHub Actions         │
                    │  (.claude/agents)   │          │  CI, backups, deploys,  │
                    │  propose → approval │          │  scheduled checks       │
                    └─────────────────────┘          └─────────────────────────┘
```

One codebase, one database per environment, many businesses. A business is a row plus configuration,
never a fork of the code. Launching the tenth business must not mean building anything a tenth time.

## Repository layout

| Path                  | What it is                                                                                       |
| --------------------- | ------------------------------------------------------------------------------------------------ |
| `apps/admin`          | The command centre: dashboard for partners and staff. Next.js.                                   |
| `apps/sites`          | The website engine: serves every business website from one deployment, chosen by hostname.       |
| `packages/core`       | The domain model as code: roles, permissions, pipeline, services, onboarding, agents, workflows. |
| `packages/db`         | Migration runner, reference-data generator and the database test suite.                          |
| `supabase/migrations` | The database schema. The only way the schema changes.                                            |
| `scripts/backup`      | Encrypted backup, restore and the restore drill.                                                 |
| `scripts/deploy`      | Deployment helpers used by GitHub Actions.                                                       |
| `scripts/security`    | Repository checks (for example: no secrets or customer details in project memory).               |
| `.claude/agents`      | One prompt per AI agent. Responsibilities, limits and escalation rules.                          |
| `.claude/skills`      | Shared procedures: starting a session, handing off, adding a migration, onboarding a business.   |
| `.github`             | CI, security scans, backups, deploys, issue and pull-request templates.                          |
| `docs`                | Setup checklist, runbooks, session handoffs.                                                     |

Tooling: pnpm workspaces and Turborepo, TypeScript in strict mode, ESLint, Prettier, Vitest. Packages
are consumed as TypeScript source (no build step between packages).

## One source of truth for the rules

`packages/core` defines the business rules once, in TypeScript:

- the seven roles and the permission each one holds (`roles.ts`, `permissions.ts`)
- the lead pipeline and which stage changes are allowed (`pipeline.ts`)
- the demolition service catalogue (`services.ts`)
- the onboarding steps and what "ready for approval" means (`onboarding.ts`)
- the quote-request contract and spam checks (`leads.ts`)
- which actions need a human approval and who may give it (`approvals.ts`)
- the AI agents and recurring workflows (`automation.ts`)
- the seventeen dashboard sections (`sections.ts`)

The database copies of the role matrix, service catalogue, approval types, agents and workflows are
**generated** from that code (`pnpm --filter @dbn/db run gen:reference`) into a migration. Changing
who can do what is therefore always a reviewed pull request, and the dashboard, the database and
the agents cannot drift apart.

## Data model

59 tables in the `public` schema, in seven migration groups:

| Group            | Tables (abridged)                                                                                                                                                                                                                                                                                                                      |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Foundation       | `businesses`, `profiles`, `memberships`, `role_definitions`, `permissions`, `role_permissions`, `system_settings`, `audit_log`                                                                                                                                                                                                         |
| Business profile | `service_catalog`, `business_services`, `service_areas`, `business_hours`, `business_insurance`, `business_social_accounts`, `media_assets`, `onboarding_steps`                                                                                                                                                                        |
| Websites         | `sites`, `domains`, `site_pages`                                                                                                                                                                                                                                                                                                       |
| CRM              | `customers`, `leads`, `lead_stage_history`, `lead_activities`, `lead_attachments`, `estimates`, `estimate_line_items`, `jobs`, `follow_ups`, `lead_transfers`                                                                                                                                                                          |
| Growth           | `gbp_profiles`, `gbp_reviews`, `gbp_review_reply_drafts`, `gbp_posts`, `gbp_metrics_daily`, `seo_keywords`, `seo_keyword_rankings`, `search_console_daily`, `analytics_daily`, `seo_audits`, `seo_issues`, `seo_scorecards`, `citations`, `content_items`, `competitors`, `competitor_snapshots`, `site_checks`, `marketing_campaigns` |
| Finance          | `revenue_entries`, `expenses`, `portfolio_expenses`                                                                                                                                                                                                                                                                                    |
| Operations       | `tasks`, `notifications`, `notification_preferences`, `agents`, `automation_workflows`, `automation_runs`, `approval_action_types`, `approval_requests`, `integration_connections`                                                                                                                                                     |

Three schemas:

- `public`: tables and the functions the API exposes.
- `authz`: the authorization functions policies call (`authz.can`, `authz.has_portfolio_permission`,
  `authz.scoped_business_ids`).
- `private`: trigger functions, helpers and tables nobody outside the database may touch (intake
  tokens, throttle counters). No grants to API roles.

### Tenancy and access

- Every business-owned table has a `business_id`. Children reference their parent with a composite
  key `(parent_id, business_id)`, so a row can never point at another business's parent, and a
  trigger stops `business_id` from being changed after insert.
- A person's access comes from `memberships`: a role either across the portfolio
  (`business_id is null`) or for one business. One membership per person per scope.
- Policies have one shape:
  `has_portfolio_permission('x') or business_id in (scoped_business_ids('x'))`.
- Roles that can do the most damage (owner, business partner, administrator) only count when the
  session was authenticated with a second factor. This is enforced in the database, not the UI.
- Trusted server code uses the service role, which bypasses RLS. It is used only for narrowly
  scoped jobs (intake, scheduled workflows), never to serve a dashboard page.

### Public access

The website engine holds only the public (anon) key. The anon role has **no table privileges at
all** and can execute exactly three functions:

| Function                                                 | Purpose                                                                                          |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `get_public_site(host)`                                  | Published brand, contact details, services, areas and navigation for the business on a hostname. |
| `get_public_page(host, path)`                            | One published page.                                                                              |
| `submit_quote_request(host, token, payload, client_key)` | Creates a customer and a lead for the business that owns the hostname.                           |

`submit_quote_request` requires a token that only the website engine's server holds (its SHA-256 is
stored in `private.intake_tokens`), validates the payload, requires consent to be contacted, and
throttles per visitor and per site. Which business a lead belongs to is decided by the hostname the
form was served from, never by anything the browser sends.

### Guard rails that live in the database

These hold no matter which app, script or agent is talking to the database:

- A business cannot become `active` without a partner's attestation that the operating location is
  genuine; changing the address clears the attestation.
- Publishing a page, a post, a review reply or a piece of content requires the matching `publish`
  permission, which no agent holds.
- A session that identifies itself as an agent is held to the rules for people in every one of
  these guards, even when the worker behind it holds the service-role key. An agent has no account
  and no permissions of its own, so it can prepare a change but cannot publish, launch a business,
  confirm a location, start spending or change anyone's access.
- Approval requests can only be decided by a signed-in human who holds the permission that action
  type requires. Decisions are final. Trusted code can create requests but can never approve them.
- A lead can only move between businesses through `lead_transfers`, which requires recorded customer
  consent and a human with `lead.transfer`.
- Every automation run passes `guard_automation_run`: the global pause switch, the workflow and
  agent switches, the retry limit, the agent's daily run allowance and the daily and monthly spend
  limits. If the pause setting is missing the system treats it as paused.
- `audit_log` is append-only and records who (person or agent) changed what.

## The two apps

**Command centre (`apps/admin`).** Server-rendered Next.js. Every request runs with the signed-in
person's own Supabase session, so row-level security decides what they see; the app adds no second
permission system on top, it only hides what the person cannot use. Navigation is generated from
`DASHBOARD_SECTIONS`.

**Website engine (`apps/sites`).** One deployment serves every business domain. A request's
hostname is normalised and looked up with `get_public_site`; the result carries the theme tokens,
content and navigation for that business. Unknown hostnames get a 404. Each business gets its own
brand (typography, palette, layout variants, voice, photography, copy) from configuration stored in
`sites` and `site_pages`; the components are shared, the result is not a template with the logo
swapped. Pages are cached and revalidated when content is published.

## Environments

| Environment | Database                                                       | Apps                                           | Who can change it                            |
| ----------- | -------------------------------------------------------------- | ---------------------------------------------- | -------------------------------------------- |
| Local       | PostgreSQL 16 with a Supabase shim (tests) or the Supabase CLI | `pnpm dev`                                     | Anyone, freely                               |
| Staging     | Supabase project `dbn-staging`                                 | Vercel preview deployments, staging subdomains | Merges to `main`, automatically              |
| Production  | Supabase project `dbn-production`                              | Vercel production, the real domains            | Manual release from `main`, partner approval |

Schema changes flow the same way code does: a migration file in a pull request, tested in CI against
a fresh database, applied to staging on merge, applied to production on release.

Staging and production do not exist yet. See [docs/SETUP_CHECKLIST.md](docs/SETUP_CHECKLIST.md).

## Automation

Agents are Claude Code subagents defined in `.claude/agents`. Recurring workflows run as GitHub
Actions (deterministic checks) or Claude scheduled tasks (work that needs judgement). Both go through
the same control plane in the database: every run is recorded in `automation_runs`, every action
with an effect outside the database is an `approval_requests` row that a human decides, and one
switch pauses everything. Details, including the list of agents and workflows and what each may do,
are in [AUTOMATIONS.md](AUTOMATIONS.md).

## Testing

| Layer        | How it is tested                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Domain rules | Vitest unit tests in `packages/core/tests`.                                                                                                                                                                                                                                                                                                                                                                                       |
| Database     | `packages/db/tests`: every migration applied to a fresh database, then tests that sign in as each of thirteen fixture users and try to read and write across businesses. Covers isolation on every business-owned table, the role matrix, MFA, public intake, the pipeline, approvals, agent limits, the pause switch and the audit log. Runs twice in CI: on PostgreSQL 16 with a shim, and on the real Supabase Postgres image. |
| Backups      | `scripts/backup/drill.sh`: back up, encrypt, decrypt, restore into a scratch database, then rehearse a recovery (migrations first, backed-up rows second) and compare row counts. Runs in CI on both databases.                                                                                                                                                                                                                   |
| Apps         | Type checking, linting and production builds in CI. Browser tests arrive with Phase 1.                                                                                                                                                                                                                                                                                                                                            |

The fast path runs against stock PostgreSQL with a small shim that provides the Supabase roles and
`auth` functions (`packages/db/sql/supabase-shim.sql`). Because a shim is an approximation, the same
suite also runs against the real Supabase Postgres image with Supabase Auth's own schema
(`scripts/db/supabase-postgres.sh`), where the migrations are applied by the non-superuser
`postgres` role exactly as `supabase db push` applies them to a hosted project.

What that does not cover: a hosted project's API gateway, connection pooler, Storage and dashboard
settings. The first run against a real project is still a setup-checklist item and will be recorded
here when done.

## What is not built yet

The honest status of each area is in [ROADMAP.md](ROADMAP.md). In short: the foundation (schema,
security model, tests, CI, backups, agent definitions, app skeletons) exists and is tested locally
and in CI. Nothing has been deployed, and no third-party integration has been connected or tested.

Known limits of the current design, each tracked as an issue:

- Agent permission lists are a registry, not yet a database identity. The database refuses the
  dangerous actions from agent sessions (above), but what an agent may _read_ is enforced only by
  the worker staying inside its list. Phase 5 gives agent sessions their own restricted database
  identity so that row-level security applies to them as it does to people.
- File storage has no buckets or policies yet.
