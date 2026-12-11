# Partner and team member onboarding

How a partner, or anyone joining later, gets access and starts working. The rule throughout: **your
own account everywhere, never someone else's password.**

## Accounts you need (partners)

| Service        | How you get in                                                                    | Second factor                            |
| -------------- | --------------------------------------------------------------------------------- | ---------------------------------------- |
| GitHub         | Invited to the organization with your own account                                 | Required                                 |
| Claude         | Your own subscription                                                             | Recommended                              |
| Supabase       | Invited to the Supabase organization                                              | Required                                 |
| Vercel         | Only the partner who holds the seat needs an account; deployments run from GitHub | Required                                 |
| Cloudflare     | Invited as a member of the account                                                | Required                                 |
| Google         | Your own Google account added to the Cloud project and each Business Profile      | Required                                 |
| Resend         | Invited to the team                                                               | Required                                 |
| Command centre | Invited by email; you set your own password and enrol an authenticator app        | Required for partners and administrators |

Keep recovery codes for each service somewhere offline. Your partner does not hold yours.

## Starting a Claude Code session

1. Open Claude Code (web, desktop or terminal) and choose the repository.
2. Claude reads `CLAUDE.md` and `HANDOFF.md` automatically. Ask "where are we?" if you want the
   summary.
3. Say what you want to work on, or ask for the next unclaimed task.
4. Each cloud session works on its own branch. Two partners can run sessions at the same time
   without affecting each other; work meets in pull requests.
5. When you stop, ask Claude to hand off. It pushes the branch, updates the issue and leaves a note
   in `docs/handoffs/` if anything is unfinished.

### Cloud environments

A cloud environment is the saved setup a session runs in: which hosts it can reach, its setup
script and its variables. Each partner can have their own, or the organization can share one.

- Keep network access limited. Package registries are reachable by default; add other hosts one at
  a time when a task needs them.
- Never store a production secret as a plain environment variable there. Sessions do not need
  production access for day-to-day work: the tests run against a local database.

### Working locally instead

```bash
git clone <repository-url>
```

```bash
pnpm install
```

```bash
pnpm db:local:start
```

```bash
pnpm verify
```

You need Node 22, pnpm 10 and PostgreSQL 16. Copy `.env.example` to `.env.local` and fill in only
the staging values you have been given.

## Picking up someone else's work

1. Read `HANDOFF.md`, then the note in `docs/handoffs/` it points to.
2. Open the issue and its pull request. The branch name is in both.
3. Check out the branch, run `pnpm verify`, and continue. Reassign the issue to yourself.

## Adding a team member (not a partner)

1. Decide the role and the business it applies to. Give the least access that lets them do the job
   (see the roles table in `SECURITY.md`). Most staff are business operators for one business.
2. A partner sends the invitation from User permissions in the command centre.
3. They get accounts on other services only if their job needs them. Most will not need GitHub.

## Removing access

The same day someone leaves or changes role:

1. Remove their membership in the command centre.
2. Remove them from GitHub, Supabase, Cloudflare, Resend, Google profiles, and any shared
   mailboxes.
3. Rotate any shared credential they could see (API keys, the intake token).
4. Check the audit log for their recent activity.
