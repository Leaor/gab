# Business registry

A human-readable index of the businesses in the portfolio. The database is the source of truth;
this file is for orientation.

**Public facts only.** Trading name, website, service area, status. No customer information, no
financial figures, no credentials, no home addresses of owners or staff.

## Eligibility: what may be registered

A business is added to the portfolio only when all of these are true:

- It is a real, legally operating business with its own registration and insurance.
- Its listed location is where it actually operates and can be reached during its stated hours, or
  it is a service-area business that says so and does not display an address.
- It offers the services and serves the areas it claims, with its own crews or contracted crews.
- It has, or will have, one Google Business Profile, not several under different names.

A partner confirms the location during onboarding. The database will not let a business go live
without that confirmation, and clears it if the address changes.

Several brands for the same crew at the same address, each with its own Google profile, is the
pattern Google suspends and the Competition Bureau calls misleading. If two "businesses" share an
address, phone line and crew, they are one business and get one profile and one website.

## Businesses

| Slug       | Trading name | Status | Operating base | Service areas | Website | Launched |
| ---------- | ------------ | ------ | -------------- | ------------- | ------- | -------- |
| _none yet_ |              |        |                |               |         |          |

Status values: `draft`, `onboarding`, `pending_approval`, `active`, `paused`, `archived`.

## Demonstration business

Phase 2 deploys a demonstration business to staging to exercise the website engine. It is
fictional and is treated accordingly:

- named so that nobody could mistake it for a real company, with "demo" visible on every page
- staging only, blocked from search engines (`noindex` and robots.txt), never on a public domain
- no Google Business Profile, no directory listings, no advertising, no reviews
- its phone number and address are obviously placeholders

It is not listed in the table above because it is not a business.

## Adding a business

Use the onboarding wizard in the command centre (Phase 1). Until it exists, follow the
`onboard-business` skill, which records the same information and the same confirmations. Then add
a row to the table above in the same pull request that records the launch.
