import { createBrowserClient } from "@supabase/ssr";
import { getSupabaseConfig } from "@/lib/env";

/**
 * Supabase client for Client Components. It reads the session from the same
 * cookies the server writes, and uses the anon key only.
 *
 * Nothing in Phase 0 calls this yet (sign-in runs as a server action); it is
 * here so later phases have one place to get a browser client from.
 *
 * NOT TESTED AGAINST A LIVE SUPABASE PROJECT: none exists yet (Phase 0).
 */
export function createClient() {
  const { url, anonKey } = getSupabaseConfig();
  return createBrowserClient(url, anonKey);
}
