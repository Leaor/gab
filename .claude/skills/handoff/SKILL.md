---
name: handoff
description: Use when finishing a session, pausing work, or when asked to hand off. Commits and pushes the work, brings HANDOFF.md, TASKS.md, CHANGELOG.md and DECISIONS.md up to date, and ends with the short summary the next person or agent needs.
---

# Hand off

The next person to open this repository, a partner or another session, knows only what is written down. A handoff is finished when they could carry on without asking you anything.

## Steps

1. Get the work onto the session's branch.
   - Run `git status`. Nothing you meant to keep should be left uncommitted, and nothing you did not mean to change should be included. Do not commit files that hold secrets, such as `.env` files or keys.
   - If code changed, run `pnpm verify` (after `pnpm db:local:start`). If it fails and you cannot fix it now, still commit to the branch, and say exactly what fails in `HANDOFF.md`. Never describe a state you did not check.
   - Commit, then push with `git push -u origin <branch>`. Never push to `main`.

2. Update `HANDOFF.md`. It describes the present state, not the history, so replace what has gone stale; do not append a diary. It should answer:
   - Current state: what works, what exists only as a skeleton, what is deployed.
   - What was done this session, in a few lines, with the pull request or commit.
   - What is in progress, and the exact next step: the file, the command, or the decision that is waiting.
   - Blockers: what is waiting on a partner, an approval or an outside service.
   - How to verify: the commands that show the state is as described.

   If you are stopping part-way through a piece of work, also leave a session note in `docs/handoffs`, following `docs/handoffs/README.md`. One file per session keeps two sessions from editing the same lines.

3. Update `TASKS.md`: what is finished, what is in progress and by whom, what is newly blocked. Add the tasks you discovered along the way, so they do not live only in this conversation.

4. Add a `CHANGELOG.md` entry for anything a user of the platform would notice. Internal restructuring does not need one.

5. Record any architectural decision in `DECISIONS.md`: what was decided, why, and what was ruled out. A decision that exists only in a conversation gets made again later, differently.

6. Check what you wrote. These files are read by every session, kept in git history and visible to anyone who can see the repository, so they never contain secrets, API keys, or customer names and contact details. Refer to a lead by its reference and to a secret by the name of its variable.

7. Commit and push the memory files together with the work they describe, so the branch tells one consistent story.

8. Finish with a short summary for the partner: what changed, what state it is in, what was verified and what was not, and the single next step.

## If you are a subagent without file-editing tools

Put the same content in your report (current state, what was done, the exact next step, blockers, how to verify) so the session that called you can record it. Do not leave it out because you cannot write the file yourself.
