import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Brand } from "@/components/brand";
import { EnvironmentBadge } from "@/components/shell/environment-badge";
import { isSupabaseConfigured, publicEnv } from "@/lib/env";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

/**
 * Email and password sign-in. No sign-up form: accounts are created by an owner.
 *
 * NOT TESTED AGAINST A LIVE SUPABASE PROJECT: none exists yet (Phase 0).
 */
export default function LoginPage() {
  if (!isSupabaseConfigured()) redirect("/setup");

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="on-hoarding flex h-14 items-center justify-between bg-sidebar px-5 text-sidebar-foreground lg:px-10">
        <Brand />
        <EnvironmentBadge environment={publicEnv.NEXT_PUBLIC_APP_ENV} />
      </header>

      <main className="mx-auto w-full max-w-md flex-1 px-5 py-10 lg:py-20">
        <h1 className="text-display text-3xl lg:text-4xl">Sign in</h1>
        <p className="mt-2 mb-8 text-lg text-muted-foreground">
          Use the email address and password for your account.
        </p>

        <LoginForm />

        <p className="mt-8 border-t border-dashed border-line-strong pt-5 text-sm text-muted-foreground">
          There is no sign-up here. Accounts are created by an owner. Password reset is not built
          yet, so ask an owner if you are locked out.
        </p>
      </main>
    </div>
  );
}
