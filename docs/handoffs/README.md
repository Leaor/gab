# Session handoffs

One file per working session that ends with something unfinished or something the next person needs
to know. Separate files mean two sessions never conflict.

**File name:** `YYYY-MM-DD-short-topic.md` (add `-2` if the name is taken).

**When to write one:** you are stopping with work in progress, you found something surprising, or
you made a call the next person might question. If the work is finished, merged and described by
its pull request, no note is needed.

**Template:**

```markdown
# <topic>

- Date: YYYY-MM-DD
- Who: <partner name or "Claude session">
- Branch: <branch> Issue: #<n> Pull request: #<n or "none yet">

## Done

## In progress (and exactly where it stops)

## Next step

## Verified how

## Watch out for
```

**Never include:** passwords, keys, tokens, customer names or contact details. Refer to leads by
reference number and to secrets by variable name.

When a note is no longer useful (its work has merged and `HANDOFF.md` reflects it), delete it in a
later pull request. Git keeps the history.
