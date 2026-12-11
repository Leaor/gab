import { headers } from "next/headers";
import type { PublicSite } from "@dbn/core";
import { getServerEnv } from "@/lib/env";
import { getSite, resolveHostname } from "@/lib/tenant";

/**
 * The website the current request is for, or null when there is none.
 *
 * Reads the Host header, which is the visitor's requested domain on Vercel.
 * Reading it makes the route dynamic: every request is resolved on its own.
 * Caching per tenant is a Phase 2 decision.
 */
export async function getRequestSite(): Promise<PublicSite | null> {
  const requestHeaders = await headers();
  const hostname = resolveHostname(
    requestHeaders.get("host"),
    getServerEnv().SITE_HOSTNAME_OVERRIDE,
  );
  if (!hostname) return null;
  return getSite(hostname);
}
