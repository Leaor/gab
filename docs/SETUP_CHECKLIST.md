# Setup checklist

Everything that needs a partner: creating accounts, paying for something, entering a credential, or
confirming a fact about a business. Engineering work that does not need a partner is in GitHub
Issues instead.

Tick items off in a pull request as they are done, with the date. **Never write a password, key or
token in this file.** Record only where the credential now lives.

Prices are approximate and were not re-checked when this was written. Confirm on the provider's
site before committing.

## Summary of costs

| Item                | To start                        | When it becomes necessary                                                                                      |
| ------------------- | ------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Claude subscription | One per partner                 | Already needed: each partner uses their own.                                                                   |
| GitHub Team         | About US$4 per person per month | Recommended now: enforced branch protection and deployment approvals on a private repository need a paid plan. |
| Supabase            | Free (two projects)             | About US$25 per month for production once it holds real customer data.                                         |
| Vercel              | Free for trying it out          | About US$20 per month (one seat) before a real business goes live: the free plan is for non-commercial use.    |
| Cloudflare          | Free                            | Domains at cost (roughly US$10 to US$15 per domain per year).                                                  |
| Resend (email)      | Free                            | A paid plan when more than one sending domain is needed.                                                       |
| Google APIs         | Free                            | No charge for the APIs we use.                                                                                 |
| Anthropic API       | Pay as you go                   | Only when scheduled agents start running. Capped by the spend limits in the database.                          |
| Uptime monitor      | Free tier                       | Not expected.                                                                                                  |

---

## 1. GitHub: shared, private, individually accessed

The repository currently sits under one partner's personal account, with a single working branch
and no `main`.

- [ ] **1.0 Confirm the repository's visibility.** It was private when this work began and was
      public when checked on 2026-12-11. While it is public, the code, these documents and every
      issue can be read by anyone. Nothing secret is in the repository (CI scans for that), but the
      brief calls for a private one. To change it: repository Settings → General → Danger Zone →
      Change repository visibility. Trade-off: branch protection and deployment approvals are free
      on a public repository and need a paid plan on a private one.
- [ ] **1.1 Create a GitHub organization** for the portfolio (a neutral name, not one business's).
      Choose the Team plan if you want the protections in 1.5 enforced.
- [ ] **1.2 Transfer this repository** into the organization (repository Settings → Transfer).
      Then update the owner in `.github/CODEOWNERS` if the username changes.
- [ ] **1.3 Invite the second partner** with their own GitHub account as an organization owner.
      Both partners turn on two-factor authentication; then require it for the organization.
- [ ] **1.4 Create `main`:** review and merge the first pull request from
      `claude/sharp-lamport-20pcxt`, then set `main` as the default branch.
- [ ] **1.5 Protect `main`:** require a pull request, one approving review, review from code
      owners, passing status checks (`Lint, types, tests, build` and `Backup and restore drill`), and
      block force pushes.
- [ ] **1.6 Add the second partner to `.github/CODEOWNERS`.**
- [ ] **1.7 Install the Claude GitHub app** on the organization so both partners' Claude Code
      sessions can open the repository.
- [ ] **1.8 Create the `staging` and `production` environments** (Settings → Environments). On
      `production`, add both partners as required reviewers and restrict it to `main`.
- [ ] **1.9 Turn on** Dependabot alerts, Dependabot security updates and secret scanning push
      protection (Settings → Code security), where the plan offers them.

## 2. Claude Code: each partner's own workspace

- [ ] **2.1 Each partner uses their own Claude account.** No shared login.
- [ ] **2.2 Each partner creates their own cloud environment** for this repository, or the
      organization shares one. Network access can be left limited; add hosts only when a task needs
      them.
- [ ] **2.3 Start a session each and confirm** that Claude reads `CLAUDE.md` and `HANDOFF.md`, that
      `pnpm verify` passes, and that the two sessions are on different branches.

Walkthrough: [runbooks/partner-onboarding.md](runbooks/partner-onboarding.md).

## 3. Supabase: database, sign-in, file storage

- [ ] **3.1 Create a Supabase organization** and invite both partners with their own accounts.
- [ ] **3.2 Create two projects** in a Canadian region (`ca-central-1`): `dbn-staging` and
      `dbn-production`. Generate a strong database password for each and store it in a password
      manager, never in the repository.
- [ ] **3.3 Apply the migrations to staging** (`supabase db push`) and report anything that fails.
      The migrations and the full security suite already pass against Supabase's own Postgres
      image, so this should be uneventful; it is still the first run against a hosted project.
      _Engineering does this with a partner present, because it needs the database password._
- [ ] **3.4 Authentication settings** (both projects): turn off open sign-ups (invitation only),
      enable TOTP multi-factor authentication, set the site URL and redirect URLs, set a minimum
      password length of 12 with leaked-password protection, and choose session timeouts.
- [ ] **3.5 Create the first owner accounts:** both partners sign up by invitation and enrol MFA;
      then an owner membership is inserted for each. _Engineering provides the exact statement._
- [ ] **3.6 Create the intake token** for the website engine: generate a random value, store it as
      the website engine's intake-token secret, and register its hash in the database with
      `private.set_intake_token`. _Engineering provides the exact steps; the token itself is never
      committed._
- [ ] **3.7 Add GitHub secrets:** `DATABASE_URL` in each of the `staging` and `production`
      environments.
- [ ] **3.8 Create a read-only backup role** in production and store its connection string as the
      repository secret `BACKUP_DATABASE_URL`.

## 4. Vercel: hosting for both apps

- [ ] **4.1 Create a Vercel team** (one seat is enough: deployments come from GitHub Actions).
- [ ] **4.2 Create two projects:** `dbn-admin` (root directory `apps/admin`) and `dbn-sites` (root
      directory `apps/sites`). Do not connect the Git integration.
- [ ] **4.3 Add environment variables** to each project for Preview and Production, using the names
      in `.env.example`.
- [ ] **4.4 Add GitHub secrets:** `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_ADMIN_PROJECT_ID`,
      `VERCEL_SITES_PROJECT_ID`.
- [ ] **4.5 Set the repository variable `DEPLOY_ENABLED` to `true`** when 3.7 and 4.1 to 4.4 are
      done. The first deployment will need engineering attention: the workflow has never run.

## 5. Domains, DNS and Cloudflare

- [ ] **5.1 Choose a neutral platform domain** for the command centre and staging sites (for
      example `admin.<platform-domain>` and `<business>.staging.<platform-domain>`).
- [ ] **5.2 Create a Cloudflare account**, invite both partners, enable two-factor authentication.
- [ ] **5.3 Register or move domains** to Cloudflare DNS: the platform domain, then one per
      business. Purchases go through the approval queue once it exists.
- [ ] **5.4 Create a Turnstile widget** per site and store the keys as environment variables.
- [ ] **5.5 Create an R2 bucket** for backups (`dbn-backups`), with an access key limited to that
      bucket, and a lifecycle rule (suggested: keep 30 daily and 12 monthly archives).

## 6. Backups

- [ ] **6.1 Each partner generates their own backup key** with `age-keygen`, on their own computer,
      and stores the private key offline (password manager and a printed copy). **The private key
      never goes into GitHub, Vercel, Supabase or this repository.**
- [ ] **6.2 Share only the public keys** (they start with `age1`) and set them, comma separated, as
      the repository variable `BACKUP_AGE_RECIPIENTS`.
- [ ] **6.3 Add** the variables `BACKUP_S3_BUCKET` and `BACKUP_S3_ENDPOINT` and the secrets
      `BACKUP_S3_ACCESS_KEY_ID` and `BACKUP_S3_SECRET_ACCESS_KEY`.
- [ ] **6.4 Set the repository variable `BACKUPS_ENABLED` to `true`** and run the workflow once by
      hand.
- [ ] **6.5 Do a restore drill:** each partner downloads an archive and restores it into a scratch
      database with their own key. Repeat every quarter. Once, rehearse a full recovery into a
      spare Supabase project as described in the runbook.

Procedure: [runbooks/backup-and-recovery.md](runbooks/backup-and-recovery.md).

## 7. Email

- [ ] **7.1 Create a Resend account** and verify the platform domain for system email (sign-in
      links, lead notifications).
- [ ] **7.2 Add SPF, DKIM and DMARC records** in Cloudflare as Resend instructs.
- [ ] **7.3 Store the API key** as `RESEND_API_KEY` in Vercel, and configure Supabase Auth to send
      through it.
- [ ] **7.4 Decide whether customer-facing email** is sent from each business's own domain (one
      verified domain per business) and whether lead alerts should also go by text message (needs
      an SMS provider and has a per-message cost).

## 8. Google

- [ ] **8.1 Create a Google Cloud project** owned by a business Google account that both partners
      can administer through their own accounts.
- [ ] **8.2 Enable** the Search Console API and the Google Analytics Data API. Create a service
      account for them and store its key as a secret.
- [ ] **8.3 Apply for Business Profile API access** from that project. Approval is manual and can
      take weeks, and Google expects an established, verified profile, so apply as soon as the
      first real business has one.
- [ ] **8.4 Configure the OAuth consent screen** and client for the Business Profile integration.
- [ ] **8.5 For each business:** verify its site in Search Console, create its Analytics property,
      and add the service account to both. Confirm that the partners' own Google accounts are
      owners or managers of its Business Profile.

Until API access is granted, profiles are managed by hand:
[runbooks/gbp-manual-workflows.md](runbooks/gbp-manual-workflows.md).

## 9. Anthropic API (for scheduled agents)

- [ ] **9.1 Create an Anthropic Console organization**, invite both partners, set a monthly spend
      limit that matches or is below the limit in the database.
- [ ] **9.2 Create an API key** for scheduled workflows and store it as a secret. Not needed until
      Phase 5.

## 10. Monitoring

- [ ] **10.1 Create a free uptime monitor** (for example UptimeRobot or Better Stack) for the
      command centre and each live site, alerting both partners.

## 11. The first business

The platform needs one real business to onboard. For it, the partners provide:

- [ ] **11.1** Legal name, trading name, business number, and how it is registered.
- [ ] **11.2** The address it actually operates from, and whether customers can visit it. A partner
      confirms this personally during onboarding.
- [ ] **11.3** Phone number and email that are answered.
- [ ] **11.4** The services it really performs and the areas it really serves.
- [ ] **11.5** Operating hours.
- [ ] **11.6** Proof of liability insurance and WSIB coverage, with expiry dates.
- [ ] **11.7** Logo and brand preferences, or a brief to create them.
- [ ] **11.8** Photographs of its own completed jobs, with permission to publish them.
- [ ] **11.9** Its existing Google Business Profile and social accounts, if any.
- [ ] **11.10** Its domain, or approval to buy one.

## 12. Legal and compliance (get professional advice)

- [ ] **12.1** Privacy policy and terms for each website reviewed by a lawyer. The platform will
      generate drafts; they are not legal advice.
- [ ] **12.2** A named privacy contact for customer requests (PIPEDA).
- [ ] **12.3** Confirm licences, permits and insurance for each business and each municipality it
      works in.
- [ ] **12.4** Confirm how each business is legally structured and that operating several brands is
      properly disclosed where required.
