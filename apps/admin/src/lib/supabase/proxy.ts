import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseConfig } from "@/lib/env";

export interface SessionRefresh {
  /** Pass-through response carrying any refreshed session cookies. */
  response: NextResponse;
  /** True when the request carries a session whose token verified. */
  signedIn: boolean;
}

/**
 * Refreshes the Supabase session for one request. Called from src/proxy.ts.
 *
 * Access tokens are short-lived. When one has expired, Supabase swaps the
 * refresh token for a new pair, and the new cookies must reach both the rest of
 * this request (so Server Components see the fresh session) and the browser.
 *
 * NOT TESTED AGAINST A LIVE SUPABASE PROJECT: none exists yet (Phase 0).
 */
export async function refreshSession(request: NextRequest): Promise<SessionRefresh> {
  const { url, anonKey } = getSupabaseConfig();
  let response = NextResponse.next({ request });

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
        // Cache headers from the library: a response that sets session cookies
        // must never be stored by a CDN.
        for (const [name, value] of Object.entries(headers)) {
          response.headers.set(name, value);
        }
      },
    },
  });

  // Keep this call directly after the client is created. getClaims() loads the
  // session, refreshes it if needed and verifies the token's signature, so the
  // answer can be trusted (unlike getSession(), which only reads the cookie).
  let signedIn = false;
  try {
    const { data, error } = await supabase.auth.getClaims();
    signedIn = !error && Boolean(data?.claims);
  } catch (error) {
    // getClaims() throws on anything that is not an auth error (a malformed
    // key set, for example). Fail closed: treat the visitor as signed out.
    console.error("Session check failed:", error instanceof Error ? error.name : "unknown error");
  }

  return { response, signedIn };
}
