# @dbn/admin: the command centre

The internal dashboard the partners use to run the portfolio. Next.js (App Router), TypeScript,
Tailwind CSS 4 and shadcn/ui. It must never be indexed: the root metadata sets `noindex`, and
every response carries `X-Robots-Tag: noindex, nofollow`.

This is the Phase 0 skeleton. It has a working frame and no features: every section says so.

## Run it

From the repository root:

```bash
pnpm install
pnpm --filter @dbn/admin dev        # http://localhost:3000
pnpm --filter @dbn/admin lint
pnpm --filter @dbn/admin typecheck  # runs `next typegen` first, then `tsc --noEmit`
pnpm --filter @dbn/admin test
pnpm --filter @dbn/admin build
pnpm --filter @dbn/admin start      # serves the production build on port 3000
```

With no environment variables the app starts and serves only `/setup` (and `/api/health`).
Copy `.env.example` to `.env.local` to configure it. Full instructions are in
`docs/SETUP_CHECKLIST.md`.

The `dev`, `build`, `start` and `typecheck` scripts set `NEXT_TELEMETRY_DISABLED=1`, so Next.js
sends no usage data whoever runs them.

## Environment variables

All optional at build time. Validated in `src/lib/env.ts`; error messages name the variable and
never print a value.

| Variable                                               | Where         | Used for                                               |
| ------------------------------------------------------ | ------------- | ------------------------------------------------------ |
| `NEXT_PUBLIC_SUPABASE_URL`                             | public        | Supabase project URL                                   |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY`                        | public        | Supabase anon key (sign-in, row-level-security access) |
| `NEXT_PUBLIC_APP_ENV`                                  | public        | `development` (default), `staging` or `production`     |
| `SUPABASE_SERVICE_ROLE_KEY`                            | server        | Declared, not used yet                                 |
| `CLOUDFLARE_API_TOKEN`, `VERCEL_TOKEN`                 | server        | Declared, not used yet. Reported on `/setup`           |
| `RESEND_API_KEY`, `ANTHROPIC_API_KEY`                  | server        | Declared, not used yet. Reported on `/setup`           |
| `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET` | server        | Declared, not used yet. Reported on `/setup`           |
| `VERCEL_GIT_COMMIT_SHA`                                | set by Vercel | Shown by `/api/health` as `commit`                     |

`NEXT_PUBLIC_*` values are inlined by Next.js when the app is **built**, on the server too.
Changing one needs a rebuild or redeploy; `/setup` and the request proxy both report what the
running build was built with.

## What is built

- **Request proxy** (`src/proxy.ts`; Next.js 16 renamed `middleware` to `proxy`). Without
  Supabase: everything redirects to `/setup`. With Supabase: the session is refreshed, visitors
  without a session go to `/login`, signed-in people are sent away from `/login`. It also sets a
  Content-Security-Policy with a per-request nonce.
- **`/setup`**: which integrations have their variables set, which variables are missing (names
  only), and the first roadmap phase that needs each. It checks presence, not connectivity.
- **`/login`**: email and password sign-in as a server action, with error messages. No sign-up and
  no password reset. Sign-out is in the account menu.
- **Dashboard shell**: navigation built from `DASHBOARD_SECTIONS` in `@dbn/core` (17 sections in
  5 groups), a sidebar that becomes a drawer below the `lg` breakpoint, the environment badge and
  the account menu. The layout checks the session again; it does not rely on the proxy alone.
- **Section pages**: `/` and one catch-all route render an honest "Not built yet" panel with the
  section's title, description and planned phase from the registry. Unknown paths are 404s.
- **`/api/health`**: `{ status, app, environment, supabaseConfigured, commit }`. Public, no secrets.
- **Security headers** on every response (`next.config.ts`): `X-Content-Type-Options`,
  `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`,
  `X-Robots-Tag`.

## What is not built

- Every dashboard section. No data is read from or written to the database yet.
- Permissions: the navigation lists every section for any signed-in person. Phase 1 filters it by
  membership.
- Invitations, password reset, multi-factor sign-in.
- Any call to Cloudflare, Vercel, Resend, Google or Anthropic.
- A dark theme.

## Not verified

Sign-in, sign-out, session refresh and the redirects **have not been run against a live Supabase
project**, because none exists yet. They were exercised only against a local stand-in for the
Supabase Auth endpoints. The first real project is the real test; the files involved say so in
their header comments (`src/proxy.ts`, `src/lib/supabase/*`, `src/lib/auth/*`, `src/app/login/*`).

## Notes for whoever works here next

- **Server actions must check the session themselves.** They are reachable by POST from anywhere;
  the proxy redirect is not a substitute.
- **Every page is rendered per request** (`dynamic = "force-dynamic"` in the root layout). The CSP
  nonce needs it, and nothing behind sign-in should come from a build-time snapshot.
- **The CSP allows inline styles** (`style-src 'self' 'unsafe-inline'`): the Radix dialog and menu
  primitives insert styles at runtime. Scripts are nonce-only. See `src/lib/security/csp.ts`.
- **shadcn/ui**: components live in `src/components/ui` (style `radix-nova`, see
  `components.json`). Add more with `pnpm dlx shadcn@latest add <name>` from this folder. The CLI
  is not a dependency of the app: its Tailwind helper file is kept as
  `src/styles/shadcn-tailwind.css`. If the CLI re-adds `@import "shadcn/tailwind.css"` to
  `globals.css`, point it back at that file (and refresh the file if the CLI is newer).
- **Design tokens** are in `src/app/globals.css`, with the reasoning. One convention runs through
  the interface: a solid outline is something that exists, a dashed outline is something that is
  not there yet.
- **Typeface**: Archivo, served from `src/fonts` (SIL Open Font License, `src/fonts/OFL.txt`).
  Nothing is loaded from a font CDN.
