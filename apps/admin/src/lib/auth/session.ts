import { cache } from "react";
import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export interface SessionUser {
  id: string;
  email: string | null;
}

/**
 * The signed-in person, or null. Verifies the session token; it does not just
 * trust the cookie. Cached for the length of one request.
 *
 * NOT TESTED AGAINST A LIVE SUPABASE PROJECT: none exists yet (Phase 0).
 */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  if (!isSupabaseConfigured()) return null;

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getClaims();
    if (error || !data?.claims) return null;

    const { sub, email } = data.claims;
    return { id: sub, email: typeof email === "string" && email !== "" ? email : null };
  } catch (error) {
    // Fail closed: anything unexpected means "not signed in".
    console.error("Session check failed:", error instanceof Error ? error.name : "unknown error");
    return null;
  }
});

/**
 * For pages and layouts that need a signed-in person. The request proxy already
 * redirects visitors without a session; this is the second check, next to the
 * content it protects, so the pages never depend on the proxy alone.
 */
export async function requireUser(): Promise<SessionUser> {
  if (!isSupabaseConfigured()) redirect("/setup");
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}
