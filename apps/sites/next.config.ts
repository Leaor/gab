import path from "node:path";
import type { NextConfig } from "next";

const monorepoRoot = path.join(import.meta.dirname, "../..");

/**
 * Sent on every response of every tenant's website.
 *
 * - X-Frame-Options is SAMEORIGIN (not DENY) so a business site may frame its
 *   own pages, but no other site can frame it.
 * - Strict-Transport-Security has no `includeSubDomains`: these are customers'
 *   domains, and their other subdomains are not ours to make promises about.
 * - There is no Content-Security-Policy yet. Phase 2 adds themes, forms and
 *   embeds, and the policy should be written with those in front of us.
 */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  // Two years. Browsers ignore this header on plain-HTTP (local) responses.
  { key: "Strict-Transport-Security", value: "max-age=63072000" },
];

const nextConfig: NextConfig = {
  // @dbn/core ships TypeScript source; Next.js compiles it with the app.
  transpilePackages: ["@dbn/core"],
  poweredByHeader: false,
  // The workspace root, stated outright so it is never guessed from lockfiles.
  turbopack: { root: monorepoRoot },
  outputFileTracingRoot: monorepoRoot,
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
};

export default nextConfig;
