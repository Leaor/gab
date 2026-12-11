"use server";

import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

/**
 * Ends the session on this device and returns to the sign-in page.
 *
 * NOT TESTED AGAINST A LIVE SUPABASE PROJECT: none exists yet (Phase 0).
 */
export async function signOut(): Promise<never> {
  if (!isSupabaseConfigured()) redirect("/setup");

  const supabase = await createClient();
  // "local" ends this device's session only. A phone left signed in at the
  // yard is not signed out because someone signed out at the office.
  const { error } = await supabase.auth.signOut({ scope: "local" });
  if (error) {
    // The cookies are cleared even when the server call fails; report the code only.
    console.error("Sign-out did not complete on the server:", error.code ?? error.name);
  }
  redirect("/login");
}
