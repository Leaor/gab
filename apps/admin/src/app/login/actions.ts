"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export interface SignInState {
  /** A message to show above the form, or null when there is nothing to report. */
  error: string | null;
  /** The email that was typed, returned so the field is not wiped after an error. */
  email: string;
}

const credentialsSchema = z.object({
  email: z.email(),
  password: z.string().min(1),
});

/**
 * Signs in with an email address and password.
 *
 * NOT TESTED AGAINST A LIVE SUPABASE PROJECT: none exists yet (Phase 0). The
 * error codes handled below are the ones documented by Supabase Auth; confirm
 * them against the real project before relying on the wording.
 *
 * There is deliberately no sign-up: accounts are created by an owner, and by
 * invitation once that is built in a later phase.
 */
export async function signIn(_previous: SignInState, formData: FormData): Promise<SignInState> {
  const rawEmail = formData.get("email");
  const email = typeof rawEmail === "string" ? rawEmail.trim() : "";

  if (!isSupabaseConfigured()) {
    return { email, error: "Sign-in is off until Supabase is configured. See the setup page." };
  }

  const credentials = credentialsSchema.safeParse({ email, password: formData.get("password") });
  if (!credentials.success) {
    return { email, error: "Enter your email address and your password." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(credentials.data);

  if (error) {
    // The code only. Never the email, the password or the full error object.
    console.error("Sign-in failed:", error.code ?? error.name);

    switch (error.code) {
      case "invalid_credentials":
        return { email, error: "That email address and password do not match an account." };
      case "email_not_confirmed":
        return {
          email,
          error:
            "This email address has not been confirmed yet. Open the confirmation email first.",
        };
      case "user_banned":
        return { email, error: "This account has been disabled. Ask an owner to restore it." };
      case "over_request_rate_limit":
        return { email, error: "Too many attempts. Wait a minute, then try again." };
      default:
        return {
          email,
          error:
            "Sign-in did not go through, and it was not because of your password. Check your connection and try again.",
        };
    }
  }

  redirect("/");
}
