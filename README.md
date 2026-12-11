# Demolition Business Network

One shared platform for launching, running and growing a portfolio of independently operated
demolition businesses in Toronto, Mississauga, Etobicoke and the wider GTA.

- **Command centre** (`apps/admin`): one dashboard for every business. Leads, customers, websites,
  Google profiles, SEO, finances, tasks, AI agents, approvals.
- **Website engine** (`apps/sites`): one deployment that serves every business's website, each with
  its own brand and content.
- **One database** with every business's data isolated from the others, and a combined view for the
  partners.
- **AI agents** that monitor, analyse and draft, and a queue where a person approves anything
  public, costly or customer-facing.

## Status

**Phase 0 of 8.** The foundation is built and tested locally: domain model, database with
row-level security, security test suite, encrypted backups, CI, agent definitions and the two app
skeletons. Nothing is deployed yet and no outside service is connected; that needs the accounts in
the [setup checklist](docs/SETUP_CHECKLIST.md).

Current state and next steps: [HANDOFF.md](HANDOFF.md). The plan: [ROADMAP.md](ROADMAP.md).

## Getting started

Requirements: Node 22, pnpm 10, PostgreSQL 16.

```bash
pnpm install
```

```bash
pnpm db:local:start
```

```bash
pnpm verify
```

```bash
pnpm dev
```

`pnpm verify` runs everything CI runs: formatting, lint, type check, unit tests, the database
security suite, and production builds of both apps.

## Layout

```
apps/
  admin/               command centre (Next.js)
  sites/               website engine (Next.js, multi-tenant by hostname)
packages/
  core/                business rules: roles, permissions, pipeline, onboarding, agents, workflows
  db/                  migration tooling, reference-data generator, database tests
supabase/migrations/   the database schema
scripts/               backup and restore, deployment, repository checks
.claude/               AI agent definitions and shared skills
.github/               CI, security scans, backup and deployment workflows, templates
docs/                  setup checklist, runbooks, session handoffs
```

## Documentation

| Read this                                          | For                                                      |
| -------------------------------------------------- | -------------------------------------------------------- |
| [HANDOFF.md](HANDOFF.md)                           | Where things stand today                                 |
| [docs/SETUP_CHECKLIST.md](docs/SETUP_CHECKLIST.md) | What the partners need to set up, in order               |
| [ROADMAP.md](ROADMAP.md)                           | The eight phases and their exit tests                    |
| [TASKS.md](TASKS.md)                               | The task queue                                           |
| [ARCHITECTURE.md](ARCHITECTURE.md)                 | How it is built                                          |
| [DECISIONS.md](DECISIONS.md)                       | Why it is built that way                                 |
| [SECURITY.md](SECURITY.md)                         | Access, data protection, incident steps                  |
| [AUTOMATIONS.md](AUTOMATIONS.md)                   | Agents, workflows, approvals and limits                  |
| [CONTRIBUTING.md](CONTRIBUTING.md)                 | How to work in this repository                           |
| [BUSINESS_REGISTRY.md](BUSINESS_REGISTRY.md)       | The businesses in the portfolio                          |
| [CHANGELOG.md](CHANGELOG.md)                       | What changed                                             |
| [docs/runbooks/](docs/runbooks/)                   | Backup and recovery, Google profiles by hand, onboarding |

## Ground rules

1. Genuine businesses only: real locations, real services, real reviews.
2. Each business's data stays with that business.
3. A person approves anything public, costly or customer-facing.
4. No secrets and no customer information in this repository.
5. No safeguard is switched off for convenience.

Private and confidential. Not open source.
