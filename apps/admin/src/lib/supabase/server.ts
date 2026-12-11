import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getSupabaseConfig } from "@/lib/env";

/**
 * Supabase client for Server Components, Server Actions and Route Handlers.
 * Create a new one for every request: never share a client between requests.
 *
 * It uses the anon key and the signed-in person's session cookies, so every
 * query runs under row-level security as that person.
 *
 * NOT TESTED AGAINST A LIVE SUPABASE PROJECT: none exists yet (Phase 0).
 */
export async function createClient() {
  const cookieStore = await cookies();
  const { url, anonKey } = getSupabaseConfig();

  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Components cannot write cookies. That is fine here: the
          // request proxy (src/proxy.ts) refreshes the session on every request
          // and writes the cookies there.
        }
      },
    },
  });
}
