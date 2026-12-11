import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured, publicEnv } from "@/lib/env";
import { buildContentSecurityPolicy, createNonce } from "@/lib/security/csp";
import { refreshSession } from "@/lib/supabase/proxy";

/**
 * Runs before every request (Next.js 16 calls this file "proxy"; it was
 * "middleware" in earlier versions).
 *
 * - Supabase not configured: only /setup and /api/health are reachable.
 * - Supabase configured: the session is refreshed, visitors without a session
 *   go to /login, and signed-in people are sent away from /login.
 * - Every page response gets a Content-Security-Policy with a fresh nonce.
 *
 * This is the first check, not the only one. The dashboard layout verifies the
 * session again (src/lib/auth/session.ts), and every server action that reads
 * or changes data must check the session itself.
 *
 * NOT TESTED AGAINST A LIVE SUPABASE PROJECT: none exists yet (Phase 0).
 */

const SETUP_PATH = "/setup";
const LOGIN_PATH = "/login";
const HEALTH_PATH = "/api/health";
const CSP_HEADER = "content-security-policy";

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl;

  // The health check answers whatever the configuration or session state.
  if (pathname === HEALTH_PATH) return NextResponse.next();

  // Next.js reads the nonce from this REQUEST header while rendering and adds
  // it to its own script tags. Setting it here also discards any policy header
  // a client tried to send.
  const policy = buildContentSecurityPolicy({
    nonce: createNonce(),
    supabaseUrl: publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    development: process.env.NODE_ENV === "development",
  });
  request.headers.set(CSP_HEADER, policy);

  const response = await route(request, pathname);
  response.headers.set(CSP_HEADER, policy);
  return response;
}

async function route(request: NextRequest, pathname: string): Promise<NextResponse> {
  if (!isSupabaseConfigured()) {
    if (pathname === SETUP_PATH) return NextResponse.next({ request });
    return redirectTo(request, SETUP_PATH);
  }

  const { response, signedIn } = await refreshSession(request);

  if (!signedIn && pathname !== LOGIN_PATH) return redirectTo(request, LOGIN_PATH, response);
  if (signedIn && pathname === LOGIN_PATH) return redirectTo(request, "/", response);
  return response;
}

/** Redirects within this app, keeping any session cookies that were just refreshed. */
function redirectTo(request: NextRequest, pathname: string, session?: NextResponse): NextResponse {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  url.search = "";

  const redirect = NextResponse.redirect(url);
  if (session) {
    for (const cookie of session.cookies.getAll()) redirect.cookies.set(cookie);
    for (const name of ["cache-control", "expires", "pragma"]) {
      const value = session.headers.get(name);
      if (value) redirect.headers.set(name, value);
    }
  }
  return redirect;
}

export const config = {
  matcher: [
    // Everything except Next.js build assets and static files. These carry no
    // data, and the sign-in and setup pages need them before anyone is signed in.
    "/((?!_next/static|_next/image|favicon\\.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2)$).*)",
  ],
};
