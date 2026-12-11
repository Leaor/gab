---
name: approval-request
description: Use when an agent or session wants to do something that needs human authorisation, such as deploying to production, publishing a page or content, changing a Google Business Profile, messaging a customer, spending money, changing access or DNS, transferring a lead or launching a business. Explains the approval queue and how to raise a request and wait.
---

# Raise an approval request

Some actions are public, costly or hard to undo. For those, an agent or session prepares the action and a person decides. The request is the one point at which a partner sees exactly what is about to happen, so it is written for them to judge, not to get past them.

## Actions that need approval

These come from `APPROVAL_ACTION_TYPES` in `packages/core/src/approvals.ts`. The person deciding must hold the permission shown, for the business concerned:

- `production_deploy` (Production deployment): needs `website.deploy`.
- `website_publish` (Publish website page): needs `website.publish`.
- `content_publish` (Publish content): needs `content.publish`.
- `gbp_profile_change` (Google Business Profile change): needs `gbp.publish`.
- `gbp_post_publish` (Google post): needs `gbp.publish`.
- `review_reply_publish` (Review reply): needs `gbp.publish`.
- `customer_communication` (Customer communication): needs `lead.manage`.
- `ad_spend` (Paid advertising): needs `finance.approve_spend`.
- `purchase` (Purchase): needs `finance.approve_spend`.
- `lead_transfer` (Lead transfer): needs `lead.transfer`, and the customer's recorded consent.
- `access_change` (Access change): needs `user.manage`.
- `domain_change` (Domain or DNS change): needs `domain.manage`.
- `business_launch` (Business launch): needs `business.approve`.

Which roles hold each permission is set in `ROLE_PERMISSIONS` in `packages/core/src/permissions.ts`. An agent raises only the types on its own `proposes` list in `AGENTS`. If you are not sure whether something needs approval, treat it as though it does.

## How the queue works

- A request contains exactly what will happen. Its `payload` is the action itself, in a form that can be carried out as written: the full text to publish, the commit to deploy, the record with its old and new value, the price and its renewal terms. A summary is not enough, because what the person approves is the payload.
- Only a signed-in person who holds the required permission can approve or reject. Requests are created by the platform on behalf of an agent or a person. An agent can raise a request and can never decide one; the database rejects the attempt. It also refuses the action itself (publishing, launching, starting a paid campaign, confirming a location, changing access) from any session that identifies itself as an agent, so an approval never lets an agent carry the action out.
- Decisions are final, and a request cannot be edited after it is raised. If the action changes, raise a new request. An approval covers only what was shown.
- A request nobody decides expires after 168 hours, which is seven days. An expired request is a "no".
- Nothing executes while automation is paused, even a request that was approved.

## Until the command centre has an approval screen

The queue exists in the database, but there is no screen for it and no hosted database yet. The dashboard plan in `packages/core/src/sections.ts` puts approvals in the Automation section, in Phase 5. Until a screen exists, the request is a GitHub issue labelled `needs-approval`, and you wait.

1. Write the request to a file outside the repository, under the headings of the approval issue form in `.github/ISSUE_TEMPLATE/approval.yml`:
   - Action type: the label from the list above.
   - Business: which business it affects, or "portfolio".
   - Exactly what will happen: the full text, change or command. No summaries.
   - Why, and what it costs.
   - How to undo it.

2. Check that the label exists, create it if it does not, then raise the issue:

   ```bash
   gh api 'repos/{owner}/{repo}/labels?per_page=100' --jq '.[].name'
   gh api 'repos/{owner}/{repo}/labels' -f name=needs-approval -f color=D93F0B
   gh api 'repos/{owner}/{repo}/issues' -f title='Approval: <action> for <business>' \
     -F body=@/path/to/request.md -f 'labels[]=needs-approval'
   ```

   Only `gh api` REST calls work in Claude Code cloud sessions.

3. Wait. The decision is a partner's explicit reply on the issue. Silence is not approval, a reaction from someone else is not approval, and approval of an earlier version does not carry over to a changed one.

4. After a decision, report it to the session that called you. A subagent does not carry out the action even once it is approved; the partner carries it out or directs how it is done, and the issue is updated with what happened.

The issue is public. Leave out customer names and contact details (use the lead reference, and a placeholder where a message greets someone by name), secret values, and any financial detail beyond the price of the thing being approved.
