import { cache } from "react";
import { createClient } from "@supabase/supabase-js";
import { isLocalHostname, normalizeHostname, publicSiteSchema, type PublicSite } from "@dbn/core";
import { getSupabaseConfig, isSupabaseConfigured } from "@/lib/env";

/**
 * Tenant resolution: which business website does this request belong to?
 *
 * One deployment serves every website. The only thing that selects a tenant is
 * the hostname the request arrived on.
 */

/**
 * Turns the request's Host header into the hostname to look up, or null when
 * the header is missing or is not a plausible hostname.
 *
 * `override` (SITE_HOSTNAME_OVERRIDE) lets a developer render one tenant on
 * their own machine. It is used ONLY when the request itself arrived on a local
 * hostname (localhost, *.localhost, *.local). A request for a real domain is
 * never redirected to another tenant by it, so it cannot affect production
 * traffic even if it is set there by mistake.
 */
export function resolveHostname(
  headerHost: string | null | undefined,
  override?: string | null,
): string | null {
  const host = normalizeHostname(headerHost);
  if (!host) return null;
  if (!isLocalHostname(host)) return host;
  return normalizeHostname(override) ?? host;
}

/** How long to wait for the database before giving up on a request. */
const LOOKUP_TIMEOUT_MS = 8_000;

/**
 * Loads the public bundle for a hostname through the `get_public_site`
 * database function, using the anon key only. The function is the engine's
 * single read path: it returns a site only when it is published and its
 * business is active, and only the data a live website shows anyway.
 *
 * Returns null when Supabase is not configured, when no published site answers
 * to the hostname, or when the result does not match `publicSiteSchema`.
 * Throws when the database cannot be reached or reports an error, so an outage
 * surfaces as a server error instead of telling visitors (and search engines)
 * that the website does not exist.
 *
 * Wrapped in React `cache()`: the page and its metadata both ask for the site,
 * and one request makes one database call.
 *
 * NOT TESTED AGAINST A LIVE SUPABASE PROJECT: none exists yet (Phase 0). The
 * result shape is covered by the database test in packages/db.
 */
export const getSite = cache(async (hostname: string): Promise<PublicSite | null> => {
  if (!isSupabaseConfigured()) return null;

  const { url, anonKey } = getSupabaseConfig();
  // No cookies and no stored session: every visitor is anonymous.
  const supabase = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  const { data, error } = await supabase
    .rpc("get_public_site", { p_hostname: hostname })
    .abortSignal(AbortSignal.timeout(LOOKUP_TIMEOUT_MS));

  if (error) {
    // The error code only. Never the hostname's data or the full error object.
    throw new Error(`get_public_site failed (${error.code || "no error code"})`);
  }
  if (data === null || data === undefined) return null;

  const parsed = publicSiteSchema.safeParse(data);
  if (!parsed.success) {
    // Paths only: where the shape was wrong, never what the data was.
    const paths = [
      ...new Set(parsed.error.issues.map((issue) => issue.path.join(".") || "(root)")),
    ];
    console.error("get_public_site returned an unexpected shape at:", paths.join(", "));
    return null;
  }

  return parsed.data;
});
