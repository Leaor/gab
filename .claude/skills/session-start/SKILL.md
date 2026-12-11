---
name: session-start
description: Use at the start of every working session in this repository, before making changes. Reads the project memory files, checks the branch and the open pull requests and issues, prepares the local tools, and reports where things stand and what the next unblocked task is.
---

# Start a session

The aim is that you and the partner you are working with know the true state of the project before anything changes. Two partners and several sessions work here at the same time, so what you remember from an earlier session may already be out of date.

## Steps

1. Read the memory files in this order: `CLAUDE.md` (the rules), `HANDOFF.md` (the present state), `TASKS.md` (the queue). If `HANDOFF.md` points to a note in `docs/handoffs`, read that too. If a file is missing or two of them disagree, say so in your summary; do not guess which is right.

2. Check where the working tree stands:

   ```bash
   git status
   git branch --show-current
   git log --oneline -10
   ```

   Never start work on `main`. It is what gets released, and changes reach it only through a reviewed pull request. If you are on `main`, switch to the session's branch or create one before touching a file. If there are uncommitted changes you did not make, leave them alone and tell the partner; another session may be working in the same tree.

3. Fetch, then look at the open pull requests and issues:

   ```bash
   git fetch origin
   gh api 'repos/{owner}/{repo}/pulls?state=open&per_page=50' \
     --jq '.[] | "#\(.number) \(.head.ref): \(.title)"'
   gh api 'repos/{owner}/{repo}/issues?state=open&per_page=100' \
     --jq '.[] | select(.pull_request == null) | "#\(.number) [\(.labels | map(.name) | join(", "))] \(.title) (\(.assignees | map(.login) | join(", ")))"'
   ```

   In Claude Code cloud sessions only `gh api` REST calls work. `gh pr`, `gh issue` and anything that uses GraphQL are refused, so do not spend time retrying them. Note which issues are assigned or marked as in progress, which carry `needs-approval` or `needs-decision`, and whether a pull request already exists for the current branch.

4. Prepare the tools you will need:
   - If `node_modules` is missing, run `pnpm install`.
   - Before database tests or `pnpm verify`, run `pnpm db:local:start`. It starts the local PostgreSQL server the database tests use, which holds throwaway test data only.

5. Tell the partner where things stand, in a few lines:
   - the branch, and whether the working tree is clean;
   - what was last finished and what is in progress, from `HANDOFF.md`;
   - what is blocked and on what: a partner's decision, an approval, or an item in `docs/SETUP_CHECKLIST.md`;
   - the next unblocked task, with its issue number.

6. Wait for the partner to confirm the task, unless they have already asked for it. Before you begin, claim its issue the way `CLAUDE.md` describes, so that a second session does not start the same work, and read the part of `ARCHITECTURE.md` that covers what you are about to touch.

## What this skill does not do

It changes nothing: no files, no commits, no issues. If something looks wrong during these checks (a failing default branch, a secret in a diff, work on `main`), report it in the summary and let the partner decide what happens next.
