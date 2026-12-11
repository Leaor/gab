---
name: onboard-business
description: Use when adding a new demolition business to the portfolio. Walks a partner through the eligibility gate, the steps defined in ONBOARDING_STEPS, the readiness check with evaluateOnboarding, launch approval and the BUSINESS_REGISTRY.md entry. Until the onboarding wizard exists, this skill is the checklist.
---

# Onboard a business

The onboarding wizard in the command centre is a Phase 1 deliverable and does not exist yet. Until it does, this skill is a checklist that a partner works through with you. You collect and check; the partner supplies the facts and makes the confirmations. Never make a confirmation on a partner's behalf.

## The gate: real businesses only

Every business in the portfolio must be a real, separately operating business with a genuine location that a partner attests to. Check this first, before collecting anything else.

Refuse to proceed, and explain why, if the business:

- has no real operating location: a virtual office, a mailbox, an address nobody works from, or an address that belongs to another company;
- shares an address with another business in the portfolio without a genuine reason. Two separately staffed companies in one yard can be a genuine reason; the same crew, phone line and address under a second name is one business, not two;
- exists only to hold a search listing or to appear in another city, with no crew, phone or operations of its own.

A listing for a business that does not really operate where it says violates Google's Business Profile guidelines. The same two partners manage every profile, so a suspension over one invented location puts every profile in the portfolio at risk, the genuine ones included. It also misleads customers about who they are hiring. Say this plainly and stop. Do not look for a version of the business that would get through.

## Steps to collect

These are the steps in `ONBOARDING_STEPS` in `packages/core/src/onboarding.ts`. Read that file before you start: it is the source of truth, and each step's schema says exactly what counts as valid.

Required before launch approval:

1. `identity` (Business identity): trading name, legal name, structure, and at least 80 characters on what is true of this business and not the others.
2. `contact` (Phone and email): the number and inbox customers will actually reach.
3. `location` (Operating location): the real address; whether it is a storefront, a service-area business or both; and a partner's confirmation that it is the genuine operating location.
4. `service_areas` (Service areas): the cities and neighbourhoods the crew genuinely travels to, with at most one marked primary.
5. `services` (Services offered): only services this business performs, chosen from the service catalogue. Each becomes a website page.
6. `hours` (Operating hours): all seven days, as the hours someone answers the phone.
7. `insurance` (Insurance): insurer, policy number, coverage amount and expiry date. An expired policy blocks launch.
8. `brand` (Logo and brand identity): the colours, type and logo that make the site its own.
9. `domain` (Domain): the domain the website will live on, with confirmation that the business controls it.

Optional, and never a reason to hold up launch:

10. `photos` (Project photographs): photographs of this business's own jobs. Stock or borrowed photographs are not allowed.
11. `google_business_profile` (Google Business Profile): link the existing profile, or record that there is none. Do not create one.
12. `social` (Social media accounts): existing accounts only.

Three answers are confirmations, not facts you can look up: that the location is genuine, that photographs are the business's own work, and that the business controls the domain. Record each as true only when a partner has said so in this conversation.

## Evaluate

Keep the answers in a JSON file keyed by step, outside the repository, because it holds details such as the policy number. Then run `evaluateOnboarding` on it:

```bash
pnpm --filter @dbn/db exec tsx -e 'import { evaluateOnboarding } from "@dbn/core"; import { readFileSync } from "node:fs"; console.log(JSON.stringify(evaluateOnboarding(JSON.parse(readFileSync(process.argv[1], "utf8"))), null, 2));' /path/to/answers.json
```

Read the result back to the partner: `percentComplete`, each entry in `blockers` (these stop the business being submitted) and each entry in `warnings` (worth fixing, not blocking). The business is ready only when `readyForApproval` is true.

## Launch

Launch always needs a human decision. Going live requires `business.approve`, which only a partner holds. When the evaluation is ready, raise a `business_launch` request with the `approval-request` skill, and wait. The database backs this up: a business cannot become `active` without a confirmed location, a location type, an address, a city and a phone number, and the confirmation is cleared if the address changes. It also refuses a launch or a location confirmation from any session acting for an agent, whatever key it holds.

## Record it

Add or update the business's row in `BUSINESS_REGISTRY.md`, with its current status, in the pull request for this work. That file holds public facts only: no customer data, no secrets, no policy or business numbers, no financial figures.

## What cannot be done yet

There is no hosted database, so nothing is entered into `businesses` or `onboarding_steps` today. The partner keeps the answers file until the wizard or the database exists to receive it. Say so in your summary, so nobody assumes the business has been set up in the platform.
