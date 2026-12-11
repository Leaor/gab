---
name: new-migration
description: Use when changing the database schema or reference data. Covers naming a migration, the row-level security helpers every table needs, the business_id conventions, security-definer functions, regenerating reference data from @dbn/core, updating the test fixtures and running the database tests.
---

# Add a database migration

The database is where the platform's promises are enforced: one business can never see another's records, nothing becomes public by accident, and an agent cannot approve its own request. The test suite checks those promises structurally, so a migration that skips a rule below fails the tests. The reasons are given so you can apply the rules to cases they do not spell out.

## Rules

1. Add a new file; never edit an old one. A migration that has been merged, or applied to staging or production, has already run somewhere, and editing it makes that database disagree with the repository. Name the new file `YYYYMMDDHHMMSS_description.sql` in `supabase/migrations`, with a timestamp later than every existing file, because migrations run in name order.

2. Every new table gets row-level security in the same migration, through one of the helpers:
   - `private.enable_tenant_rls('public.<table>', '<read permission>', '<write permission>')` for a table with `business_id`. It also adds the trigger that stops `business_id` changing and the audit trigger. Two optional flags follow: audit (default true) and allow delete (default true).
   - `private.enable_portfolio_rls('public.<table>', '<read permission>', '<write permission>')` for a portfolio-level table with no `business_id`. Pass null as the write permission when only migrations and trusted code change the table.
   - `private.enable_reference_rls('public.<table>')` for reference data that every signed-in user may read and nobody may change through the API.

   The helpers refuse a permission key that does not exist. Write policies by hand only for a table none of the helpers fits, and say why in a comment.

3. A table owned by a business carries `business_id`, not null and referencing `public.businesses`. If other tables will point at it, declare `unique (id, business_id)`, and have each child reference both columns: `foreign key (parent_id, business_id) references public.parent (id, business_id)`. A child row then cannot point at a parent in another business.

4. A security-definer function sets `search_path = ''`, names every object with its schema, and revokes execute from `public`; then grant it only to the roles that need it. Keep helpers in `private` or `authz` unless the API has to call them. Grant nothing new to `anon`: the anonymous role may call exactly three functions, and a test lists them.

5. Never add a column that stores a secret. The database records the name of a secret (`secret_ref`), never its value, and a test rejects column names that look like credentials.

6. Reference data (roles, permissions, the role matrix, services, approval types, agents, workflows) lives in `@dbn/core` and is generated, not written by hand. Change it in `packages/core/src`, then run:

   ```bash
   pnpm --filter @dbn/db gen:reference
   ```

   This writes a new migration that brings the reference tables into step. The `--initial` flag rewrites the two initial reference files instead, and is only for the time before anything has been deployed; `HANDOFF.md` says whether that is still true. If your table uses a new permission, generate the reference migration first so that it sorts before the migration that needs it.

7. Add a fixture row for both test businesses in `packages/db/tests/support/fixtures.sql`. Rows inserted in `test_fixtures.seed_business` are created once for each business. The isolation test finds every table with a `business_id` column and fails if either business has no row in it.

8. Run the database tests, then everything:

   ```bash
   pnpm db:local:start && pnpm db:test
   ```

   ```bash
   pnpm verify
   ```

   If a structural test fails, fix the migration. Do not change the test to accept it; a change to one of those tests is a security decision for the partners.

## What a session does not do

A session never applies a migration to a hosted database. That happens through the deployment pipeline after review, so that every database is built from the same files in the same order. The local test server (`pnpm db:local:start`) holds throwaway data and is the only database a session changes directly.
