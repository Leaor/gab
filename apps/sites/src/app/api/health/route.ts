import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/env";

// Answer from the running server every time, never from a build-time snapshot.
export const dynamic = "force-dynamic";

/**
 * Liveness check for uptime monitors and deploy scripts. It answers on every
 * hostname and reveals nothing about tenants.
 */
export function GET() {
  return NextResponse.json(
    { status: "ok", app: "sites", supabaseConfigured: isSupabaseConfigured() },
    { headers: { "Cache-Control": "no-store" } },
  );
}
