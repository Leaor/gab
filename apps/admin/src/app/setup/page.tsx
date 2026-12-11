import type { Metadata } from "next";
import Link from "next/link";
import { CircleCheck, CircleDashed, TriangleAlert } from "lucide-react";
import { Brand } from "@/components/brand";
import { EnvironmentBadge } from "@/components/shell/environment-badge";
import { getIntegrationEnv, isSupabaseConfigured, publicEnv } from "@/lib/env";
import { getIntegrationStatuses, type IntegrationStatus } from "@/lib/integrations";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Setup" };

// Read the server's environment on every request, never a build-time snapshot.
export const dynamic = "force-dynamic";

/**
 * What the platform is connected to and what is still missing. It works with
 * no environment variables at all: while Supabase is not configured, this is
 * the only page the app serves.
 *
 * It reports variable names only. Values are never read into the page.
 */
export default function SetupPage() {
  const statuses = getIntegrationStatuses(getIntegrationEnv());
  const configuredCount = statuses.filter((status) => status.configured).length;
  const supabaseReady = isSupabaseConfigured();

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="on-hoarding flex h-14 items-center justify-between bg-sidebar px-5 text-sidebar-foreground lg:px-10">
        <Brand />
        <EnvironmentBadge environment={publicEnv.NEXT_PUBLIC_APP_ENV} />
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-10 lg:py-16">
        <h1 className="text-display text-3xl lg:text-4xl">Setup</h1>
        <p className="mt-2 text-lg text-muted-foreground">
          The outside services this platform connects to, and what each one still needs.
        </p>

        {supabaseReady ? (
          <p className="mt-6">
            <Link
              href="/"
              className="inline-flex min-h-9 items-center font-medium underline decoration-line-strong underline-offset-4 hover:decoration-foreground"
            >
              Go to the command centre
            </Link>
          </p>
        ) : (
          <div className="mt-6 flex gap-3 rounded-md border border-caution bg-caution-surface px-4 py-3.5 text-caution">
            <TriangleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
            <div>
              <p className="font-semibold">Sign-in is off until Supabase is configured.</p>
              <p className="mt-0.5">Every other page sends you back here until then.</p>
            </div>
          </div>
        )}

        <h2 className="text-display mt-10 text-xl">
          {configuredCount} of {statuses.length} configured
        </h2>

        <ul className="mt-4 flex flex-col gap-3">
          {statuses.map((status) => (
            <IntegrationRow key={status.key} status={status} />
          ))}
        </ul>

        <div className="mt-10 flex max-w-[65ch] flex-col gap-3 border-t pt-6 text-sm text-muted-foreground">
          <p>
            This page checks only that each variable has a value. It does not test the connection,
            and it never shows a value.
          </p>
          <p>
            Variables starting with <code>NEXT_PUBLIC_</code> are read when the app is built. After
            changing one, rebuild or redeploy before checking this page again.
          </p>
          <p>
            Step-by-step instructions are in <code>docs/SETUP_CHECKLIST.md</code> in the repository.
          </p>
        </div>
      </main>
    </div>
  );
}

/** Solid outline when configured, dashed when not: the app's "exists / not there yet" convention. */
function IntegrationRow({ status }: { status: IntegrationStatus }) {
  const StatusIcon = status.configured ? CircleCheck : CircleDashed;

  return (
    <li
      className={cn(
        // Phone: name and status share the first row, everything else stacks.
        // From `sm` up: two columns, with the missing variables beside the description.
        "grid grid-cols-[minmax(0,1fr)_auto] gap-x-6 gap-y-1 rounded-lg border-[1.5px] px-4 py-4 sm:grid-cols-[minmax(0,1fr)_17.5rem] lg:px-5",
        status.configured
          ? "border-solid border-line-strong bg-card"
          : "border-dashed border-line-strong",
      )}
    >
      <h3 className="text-lg font-semibold">{status.name}</h3>
      <p
        className={cn(
          "inline-flex items-center gap-1.5 text-sm font-semibold",
          status.configured ? "text-ok" : "text-foreground",
        )}
      >
        <StatusIcon aria-hidden="true" className="size-4" />
        {status.configured ? "Configured" : "Not configured"}
      </p>

      <div className="col-span-2 sm:col-span-1">
        <p>{status.purpose}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          The command centre first uses it in Phase {status.phase}.
        </p>
      </div>

      {status.missing.length > 0 ? (
        <div className="col-span-2 mt-2 sm:col-span-1 sm:mt-0">
          <p className="text-sm text-muted-foreground">
            {status.missing.length === 1 ? "Missing variable" : "Missing variables"}
          </p>
          <ul className="mt-1 flex flex-col gap-1">
            {status.missing.map((name) => (
              <li key={name}>
                <code className="text-[0.8125rem] break-all">{name}</code>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </li>
  );
}
