# Roadmap

Eight phases. Each has an exit test: a phase is done when the test passes, not when the code is
written. Status is updated in the same pull request as the work.

| Phase | Name                | Status                                      |
| ----- | ------------------- | ------------------------------------------- |
| 0     | Infrastructure      | Built and tested locally; accounts pending  |
| 1     | Core platform       | Next                                        |
| 2     | Website factory     | Not started                                 |
| 3     | CRM                 | Schema done; application not started        |
| 4     | Google integrations | Schema done; blocked on Google access       |
| 5     | AI automation       | Designed; control plane done; workflows off |
| 6     | Analytics           | Schema done; application not started        |
| 7     | Scaling             | Not started                                 |

"Schema done" means the tables, security policies and database rules exist and are tested. It does
not mean there is a screen for it.

---

## Phase 0: Infrastructure

Repository, architecture, documentation, database structure, security model, collaboration workflow.

Done:

- [x] Monorepo, tooling, CI (format, lint, types, tests, builds)
- [x] Domain model in code with unit tests
- [x] Database schema with row-level security and an isolation test suite
- [x] Migrations and the security suite verified against the real Supabase Postgres image
- [x] Approval queue, automation control plane, pause switch, audit log (database level)
- [x] Encrypted backup, restore and recovery with an automated drill
- [x] Dependency and secret scanning workflows
- [x] App skeletons for the command centre and the website engine
- [x] Eleven agent definitions and shared skills
- [x] Project memory files, runbooks, setup checklist
- [x] Issues, labels and milestones for the work ahead

Waiting on the partners ([setup checklist](docs/SETUP_CHECKLIST.md)):

- [ ] GitHub organization, second partner added, `main` created and protected
- [ ] Supabase staging and production projects; migrations applied to a real project
- [ ] Vercel, Cloudflare and Resend accounts; first staging deployment
- [ ] Backup keys generated; first production backup and restore drill

**Exit test:** both partners can sign in to a deployed staging command centre with their own
accounts and MFA; a pull request from either partner runs CI and cannot merge without review; a
backup taken from staging restores into a scratch database.

## Phase 1: Core platform

Sign-in, portfolio management, business onboarding, the administrative dashboard.

- Sign-in, MFA enrolment, session handling, sign-out everywhere
- Portfolio overview and business management pages
- Onboarding wizard with progress tracker, missing-information list and approval step
- User and permission management
- Approval queue, notifications, audit log and system settings pages
- Task management page
- Browser tests for the critical paths

**Exit test:** a partner onboards a business from nothing to "ready for approval" in the dashboard,
the other partner approves the launch, and a business operator invited to that business sees only
that business.

## Phase 2: Website factory

- Theme system: typography, palette, layout variants, voice, per business
- Page types: home, about, ten service pages, portfolio, service areas, quote, contact, FAQ, blog,
  privacy, terms
- Quote form with photo upload, honeypot, Turnstile and server-side validation
- Structured data, sitemap, robots.txt, canonical URLs, metadata
- Visual configuration in the command centre, with preview and publish-through-approval
- Accessibility and performance budgets checked in CI
- A demonstration business on staging, clearly marked as a demo and blocked from search engines

**Exit test:** two businesses configured through the dashboard produce two sites a visitor would
not recognise as siblings; both pass accessibility and performance checks; a quote submitted on
each lands in the right business's pipeline and nowhere else.

## Phase 3: CRM

- Pipeline board across the nine stages, with the transition rules enforced
- Lead detail: contact, property, description, photos, source, activity history
- Customers, estimates with line items and HST, jobs and scheduling
- Follow-up reminders and overdue views
- Instant new-lead notifications by email (and SMS if the partners choose a provider)
- Lead transfer with consent
- Customer data access and deletion procedure

**Exit test:** a quote request from a staging site reaches the assigned person's inbox within a
minute, moves through every stage to completed, and its revenue appears in that business's figures.

## Phase 4: Google integrations

- Search Console and Analytics imports for each site
- Google Business Profile: connect authorised profiles, sync information, monitor reviews, draft
  replies, prepare posts, track verification and health
- Documented manual procedure wherever the API does not allow something
- Alerts for negative reviews, profile changes, suspensions and missing information

**Exit test:** for one real, verified business, yesterday's Search Console and profile data appear
in the dashboard without anyone copying them, and a review reply drafted by the agent is published
only after a partner approves it.

Depends on Google approving API access for the Business Profile APIs, which can take weeks. Apply
early (setup checklist).

## Phase 5: AI automation

- Runner for scheduled workflows with run logging, retries and spend accounting
- A restricted database identity for agent sessions, so row-level security limits what each agent
  can read and write (nothing is switched on before this)
- Turn on the daily workflows one at a time, then weekly, then monthly
- Agents, automation centre and approval pages show real runs
- Notification routing for failures and escalations

**Exit test:** the daily workflows run unattended for two weeks, every run is logged, nothing was
published or sent without an approval, and flipping the pause switch stops everything within one
scheduling cycle.

## Phase 6: Analytics

- Portfolio dashboard: leads, conversion, revenue, margin by business
- SEO scorecard per business and keyword tracking views
- Conversion tracking from first visit to completed job
- Revenue, expenses, customer acquisition cost and profitability by service and area
- Weekly and monthly reports

**Exit test:** the monthly review for a business can be read from the dashboard and matches the
underlying records when spot-checked by hand.

## Phase 7: Scaling

- Onboarding a new business end to end in under a day of partner time
- Automated domain, DNS, email and deployment setup with approvals at each costly step
- Load, cost and security review at ten businesses
- Playbook for expanding beyond the GTA

**Exit test:** a third real business goes from onboarding form to live website and working pipeline
without a developer writing code.
