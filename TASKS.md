# Tasks

The queue of work, grouped by what is ready. **GitHub Issues are the source of truth**; this file
is a map for orientation. If the two disagree, the issue is right: fix this file in your pull
request.

How to take a task:

1. Pick one from "Ready now" whose dependencies are closed.
2. Assign the issue to yourself and add the `in-progress` label.
3. Work on your own branch, open a pull request that says `Closes #<number>`.

Labels: `phase-0` to `phase-7`, `task`, `epic`, `partner-action` (needs a partner), `needs-decision`,
`needs-approval`, `blocked`, `in-progress`, `security`, and `area:*`.

_Last updated: 2026-12-11_

## Ready now: engineering (no partner needed)

These can start today, in parallel, in separate sessions.

| Issue                                         | Task                                                                | Depends on |
| --------------------------------------------- | ------------------------------------------------------------------- | ---------- |
| [#19](https://github.com/Leaor/gab/issues/19) | Command centre: sign-in, MFA enrolment, sessions and sign-out       | nothing    |
| [#18](https://github.com/Leaor/gab/issues/18) | Typed data access: generated database types and a small query layer | nothing    |
| [#16](https://github.com/Leaor/gab/issues/16) | Run the database suite against the real Supabase image in CI        | nothing    |

Next, once sign-in and typed data access have merged:

| Issue                                         | Task                                                                           | Depends on                                                                                   |
| --------------------------------------------- | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| [#20](https://github.com/Leaor/gab/issues/20) | Command centre: portfolio overview and business management pages               | [#19](https://github.com/Leaor/gab/issues/19), [#18](https://github.com/Leaor/gab/issues/18) |
| [#24](https://github.com/Leaor/gab/issues/24) | Command centre: user and permission management                                 | [#19](https://github.com/Leaor/gab/issues/19)                                                |
| [#22](https://github.com/Leaor/gab/issues/22) | Command centre: approval queue                                                 | [#19](https://github.com/Leaor/gab/issues/19), [#18](https://github.com/Leaor/gab/issues/18) |
| [#25](https://github.com/Leaor/gab/issues/25) | Command centre: notifications, audit log, system settings and the pause switch | [#19](https://github.com/Leaor/gab/issues/19), [#18](https://github.com/Leaor/gab/issues/18) |
| [#26](https://github.com/Leaor/gab/issues/26) | Command centre: task management                                                | [#19](https://github.com/Leaor/gab/issues/19), [#18](https://github.com/Leaor/gab/issues/18) |
| [#27](https://github.com/Leaor/gab/issues/27) | Browser tests for the critical paths, run in CI                                | [#19](https://github.com/Leaor/gab/issues/19)                                                |

Website engine work that does not need accounts can also start early:

| Issue                                         | Task                                                                          | Depends on                                    |
| --------------------------------------------- | ----------------------------------------------------------------------------- | --------------------------------------------- |
| [#28](https://github.com/Leaor/gab/issues/28) | Epic: website factory                                                         | nothing                                       |
| [#29](https://github.com/Leaor/gab/issues/29) | Website engine: brand and theme system                                        | [#28](https://github.com/Leaor/gab/issues/28) |
| [#30](https://github.com/Leaor/gab/issues/30) | Website engine: page set for a demolition business                            | [#29](https://github.com/Leaor/gab/issues/29) |
| [#32](https://github.com/Leaor/gab/issues/32) | Website engine: sitemap, robots, canonical URLs, structured data and metadata | [#30](https://github.com/Leaor/gab/issues/30) |
| [#35](https://github.com/Leaor/gab/issues/35) | Accessibility and performance budgets in CI for the website engine            | [#30](https://github.com/Leaor/gab/issues/30) |

## Waiting on the partners

Each of these needs an account, a payment, a credential or a confirmation. Details and order are in
[docs/SETUP_CHECKLIST.md](docs/SETUP_CHECKLIST.md). The first three unblock the most.

| Issue                                         | Task                                                                         | Depends on                                                                               |
| --------------------------------------------- | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| [#1](https://github.com/Leaor/gab/issues/1)   | Partner setup: GitHub organization, repository transfer, second partner      | nothing                                                                                  |
| [#4](https://github.com/Leaor/gab/issues/4)   | Partner setup: Supabase staging and production projects                      | nothing                                                                                  |
| [#12](https://github.com/Leaor/gab/issues/12) | Partner input: details of the first real business to onboard                 | nothing                                                                                  |
| [#2](https://github.com/Leaor/gab/issues/2)   | Partner setup: create and protect `main`, create deployment environments     | [#1](https://github.com/Leaor/gab/issues/1)                                              |
| [#3](https://github.com/Leaor/gab/issues/3)   | Partner setup: each partner's Claude Code environment and a two-session test | [#1](https://github.com/Leaor/gab/issues/1)                                              |
| [#6](https://github.com/Leaor/gab/issues/6)   | Partner setup: Vercel team, two projects and deployment secrets              | nothing                                                                                  |
| [#8](https://github.com/Leaor/gab/issues/8)   | Partner setup: platform domain, Cloudflare, Turnstile and backup bucket      | nothing                                                                                  |
| [#9](https://github.com/Leaor/gab/issues/9)   | Partner setup: backup keys, nightly backup switched on, first restore drill  | [#5](https://github.com/Leaor/gab/issues/5), [#8](https://github.com/Leaor/gab/issues/8) |
| [#10](https://github.com/Leaor/gab/issues/10) | Partner setup: Resend account and sending domain                             | [#8](https://github.com/Leaor/gab/issues/8)                                              |
| [#11](https://github.com/Leaor/gab/issues/11) | Partner setup: Google Cloud project and Business Profile API access request  | nothing                                                                                  |
| [#13](https://github.com/Leaor/gab/issues/13) | Partner setup: legal review of privacy policy, terms and business structure  | nothing                                                                                  |
| [#14](https://github.com/Leaor/gab/issues/14) | Partner setup: external uptime monitor                                       | [#7](https://github.com/Leaor/gab/issues/7)                                              |
| [#15](https://github.com/Leaor/gab/issues/15) | Decision: hosting plan before the first real business goes live              | nothing                                                                                  |

## Blocked on setup

Engineering tasks that need something from the list above first.

| Issue                                         | Task                                                                                      | Depends on                                                                                                                                |
| --------------------------------------------- | ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| [#5](https://github.com/Leaor/gab/issues/5)   | Apply the migrations to the real Supabase staging project and reconcile differences       | [#4](https://github.com/Leaor/gab/issues/4)                                                                                               |
| [#7](https://github.com/Leaor/gab/issues/7)   | First staging deployment: run and fix the deploy workflow                                 | [#5](https://github.com/Leaor/gab/issues/5), [#6](https://github.com/Leaor/gab/issues/6), [#2](https://github.com/Leaor/gab/issues/2)     |
| [#17](https://github.com/Leaor/gab/issues/17) | File storage: buckets and access policies for logos, project photos and quote attachments | [#5](https://github.com/Leaor/gab/issues/5)                                                                                               |
| [#46](https://github.com/Leaor/gab/issues/46) | Back up files in Supabase Storage                                                         | [#17](https://github.com/Leaor/gab/issues/17), [#9](https://github.com/Leaor/gab/issues/9)                                                |
| [#21](https://github.com/Leaor/gab/issues/21) | Command centre: business onboarding wizard with progress tracker                          | [#20](https://github.com/Leaor/gab/issues/20), [#17](https://github.com/Leaor/gab/issues/17)                                              |
| [#23](https://github.com/Leaor/gab/issues/23) | Business launch: approval and automatic provisioning                                      | [#21](https://github.com/Leaor/gab/issues/21), [#22](https://github.com/Leaor/gab/issues/22)                                              |
| [#31](https://github.com/Leaor/gab/issues/31) | Website engine: quote request form with photo upload and spam protection                  | [#30](https://github.com/Leaor/gab/issues/30), [#17](https://github.com/Leaor/gab/issues/17)                                              |
| [#33](https://github.com/Leaor/gab/issues/33) | Command centre: visual website configuration with preview and approved publishing         | [#29](https://github.com/Leaor/gab/issues/29), [#22](https://github.com/Leaor/gab/issues/22)                                              |
| [#34](https://github.com/Leaor/gab/issues/34) | Demonstration business on staging                                                         | [#31](https://github.com/Leaor/gab/issues/31), [#32](https://github.com/Leaor/gab/issues/32), [#7](https://github.com/Leaor/gab/issues/7) |

## Later phases

Epics are broken into tasks when their phase starts.

| Issue                                         | Task                                                                             | Depends on                                                                                   |
| --------------------------------------------- | -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| [#36](https://github.com/Leaor/gab/issues/36) | Epic: CRM application                                                            | nothing                                                                                      |
| [#37](https://github.com/Leaor/gab/issues/37) | Instant new-lead notifications                                                   | [#36](https://github.com/Leaor/gab/issues/36), [#10](https://github.com/Leaor/gab/issues/10) |
| [#38](https://github.com/Leaor/gab/issues/38) | Lead transfer with consent, and the customer data request procedure              | [#36](https://github.com/Leaor/gab/issues/36), [#22](https://github.com/Leaor/gab/issues/22) |
| [#39](https://github.com/Leaor/gab/issues/39) | Epic: Search Console and Analytics integration                                   | [#11](https://github.com/Leaor/gab/issues/11)                                                |
| [#40](https://github.com/Leaor/gab/issues/40) | Epic: Google Business Profile management                                         | [#11](https://github.com/Leaor/gab/issues/11)                                                |
| [#41](https://github.com/Leaor/gab/issues/41) | Epic: workflow runner and switching workflows on                                 | nothing                                                                                      |
| [#42](https://github.com/Leaor/gab/issues/42) | Command centre: AI agents and automation centre pages                            | [#25](https://github.com/Leaor/gab/issues/25)                                                |
| [#45](https://github.com/Leaor/gab/issues/45) | Agent sessions use a restricted database identity enforced by row-level security | [#41](https://github.com/Leaor/gab/issues/41)                                                |
| [#43](https://github.com/Leaor/gab/issues/43) | Epic: portfolio analytics, SEO scorecards and financial reporting                | nothing                                                                                      |
| [#44](https://github.com/Leaor/gab/issues/44) | Epic: launching additional businesses quickly                                    | nothing                                                                                      |
