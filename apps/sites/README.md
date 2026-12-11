# @dbn/sites: the website engine

One deployment serves every business website. The tenant is chosen by the hostname the request
arrives on, and by nothing else. Next.js (App Router), TypeScript and Tailwind CSS 4.

This is the Phase 0 skeleton: it proves the path from hostname to database to page. The full page
set, per-business themes, forms, the sitemap and structured data are Phase 2.

## Run it

From the repository root:

```bash
pnpm install
pnpm --filter @dbn/sites dev        # http://localhost:3001
pnpm --filter @dbn/sites lint
pnpm --filter @dbn/sites typecheck  # runs `next typegen` first, then `tsc --noEmit`
pnpm --filter @dbn/sites test
pnpm --filter @dbn/sites build
pnpm --filter @dbn/sites start      # serves the production build on port 3001
```

With no environment variables the app starts and answers every request with a neutral
"This website is not available" page (HTTP 404). Copy `.env.example` to `.env.local` to configure
it.

To see one tenant locally, set `SITE_HOSTNAME_OVERRIDE` to that site's hostname and open
`http://localhost:3001`. Use `localhost`, not `127.0.0.1`: the override applies only to hostnames
that `isLocalHostname` in `@dbn/core` recognises (`localhost`, `*.localhost`, `*.local`).

The `dev`, `build`, `start` and `typecheck` scripts set `NEXT_TELEMETRY_DISABLED=1`, so Next.js
sends no usage data whoever runs them.

## Environment variables

All optional at build time. Validated in `src/lib/env.ts`.

| Variable                        | Where  | Used for                                                                                   |
| ------------------------------- | ------ | ------------------------------------------------------------------------------------------ |
| `NEXT_PUBLIC_SUPABASE_URL`      | public | Supabase project URL                                                                       |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | public | Supabase anon key. The engine holds no other key                                           |
| `NEXT_PUBLIC_APP_ENV`           | public | `development` (default), `staging` or `production`. Only `production` allows indexing      |
| `SITE_HOSTNAME_OVERRIDE`        | server | Development only: tenant to render on a local hostname. Ignored for every other request    |
| `LEAD_INTAKE_TOKEN`             | server | Secret presented to `submit_quote_request` with each quote request. Not used until Phase 2 |

`NEXT_PUBLIC_*` values are inlined by Next.js when the app is **built**. Changing one needs a
rebuild or redeploy.

## How a request is resolved

1. `resolveHostname` (`src/lib/tenant.ts`) normalises the `Host` header: lower case, no port, no
   trailing dot, no leading `www.`. Anything that is not a plausible hostname resolves to nothing.
2. `getSite` calls the database function `get_public_site(p_hostname)` with the anon key, with no
   cookies and no stored session. The function returns a site only when it is published and its
   business is active.
3. The result is checked against `publicSiteSchema` from `@dbn/core`. If it does not match, the
   server logs **which fields** were wrong (never the data) and the request is treated as "no
   website".
4. No website: HTTP 404 and the neutral page. Database unreachable or erroring: HTTP 500 and a
   neutral "temporarily unavailable" page, so an outage is never reported as "this site does not
   exist".

`getSite` is wrapped in React `cache()`, so the page and its metadata share one database call per
request.

### Known limitation: the "no website" page needs JavaScript on `/`

When a page that is rendered per request calls `notFound()`, Next.js 16.5 answers with the right
status (404), the neutral `<title>` and `noindex`, but an **empty body**; the browser then draws
`not-found.tsx`. With JavaScript off, the visitor sees a blank page. The same applies to the 500
page (`error.tsx`). Paths that match no route (`/anything`) are not affected: they are answered
with the not-found page as HTML.

Nothing leaks either way. It is left as is because the fix depends on a Phase 2 decision: how
tenant pages are cached. The two candidates are resolving the tenant in a request proxy (one more
database call per request unless it is cached) or rendering tenant pages statically per hostname
and revalidating them on publish.

## What is built

- Tenant resolution and its unit tests (`src/lib/tenant.ts`, `src/lib/tenant.test.ts`).
- A plain home page from real data only: business name, description, a click-to-call link, the
  list of services and the list of service areas. No sample content, neutral styling.
- `generateMetadata`: the business name as the title; `noindex` unless `NEXT_PUBLIC_APP_ENV` is
  `production`.
- Neutral not-found and error pages that say nothing about the platform or other tenants.
- `/api/health`: `{ status, app, supabaseConfigured }`.
- Security headers on every response (`next.config.ts`): `X-Content-Type-Options`,
  `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy`, `Permissions-Policy`,
  `Strict-Transport-Security` (without `includeSubDomains`: these are customers' domains).

## What is not built (Phase 2)

- Every page other than the home page, and everything in `get_public_page`.
- Themes, logos and brand colours (`site.theme` is loaded but not used).
- Opening hours, address, social links and the insured flag (loaded but not shown).
- Quote forms and lead intake.
- `sitemap.xml`, `robots.txt`, structured data, canonical URLs, redirects to the primary hostname.
- Per-page `noindex`, caching, and a Content-Security-Policy.

## Not verified

`getSite` **has not been run against a live Supabase project**, because none exists yet. It was
exercised against a local stand-in that answers the one RPC call. The shape of the real function's
output is covered by the database test in `packages/db`.
