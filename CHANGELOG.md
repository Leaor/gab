# Changelog

Notable changes, newest first. Dates are ISO (year-month-day).

## Unreleased

### Added

- Monorepo with pnpm workspaces, Turborepo, TypeScript, ESLint, Prettier and Vitest.
- `@dbn/core`: roles and permissions, lead pipeline, demolition service catalogue, onboarding rules,
  quote-request validation, approval action types, agent and workflow registry, dashboard sections.
- Database schema (59 tables) with row-level security on every table, business-level isolation,
  MFA-aware authorization, append-only audit log, approval queue, automation control plane with
  pause switch, retry and spend limits, and public quote intake with token and throttling.
- Database test suite running against PostgreSQL 16 with a Supabase shim, and against the real
  Supabase Postgres image with Supabase Auth's schema.
- A database rule that refuses publishing, launching, spending and access changes from any session
  acting for an AI agent, whatever key it holds.
- Encrypted backup and restore scripts, a recovery mode that loads a backup into a freshly migrated
  project, and a drill that rehearses all of it.
- GitHub Actions: CI, security scans, scheduled backup (inactive until configured), deployment
  (inactive until configured).
- Command centre and website engine app skeletons.
- Eleven AI agent definitions and five shared skills.
- Project documentation: architecture, decisions, security, roadmap, automations, runbooks and the
  partner setup checklist.

### Fixed

- The backup scripts now stop early when the PostgreSQL client tools and the server are different
  major versions. A newer `pg_dump` produced backups that an older server could not restore; CI
  found it.
- The finance agent's daily run allowance now covers its five monthly workflows and their retries.

### Changed

- The read-only role no longer sees estimates or jobs, which carry prices and site addresses.
