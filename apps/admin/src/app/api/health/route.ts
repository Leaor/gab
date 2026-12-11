import { NextResponse } from "next/server";
import { getServerEnv, isSupabaseConfigured, publicEnv } from "@/lib/env";

// Answer from the running server every time, never from a build-time snapshot.
export const dynamic = "force-dynamic";

/**
 * Liveness check for uptime monitors and deploy scripts. Public on purpose:
 * it says whether the app is up and how it is configured, and nothing secret.
 */
export function GET() {
  return NextResponse.json(
    {
      status: "ok",
      app: "admin",
      environment: publicEnv.NEXT_PUBLIC_APP_ENV,
      supabaseConfigured: isSupabaseConfigured(),
      commit: getServerEnv().VERCEL_GIT_COMMIT_SHA ?? null,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
