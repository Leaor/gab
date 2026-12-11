import path from "node:path";
import type { NextConfig } from "next";

const monorepoRoot = path.join(import.meta.dirname, "../..");

/**
 * Sent on every response, pages and assets alike. The Content-Security-Policy
 * is not here: it needs a fresh nonce per request, so src/proxy.ts sets it.
 */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  // Two years. Browsers ignore this header on plain-HTTP (local) responses.
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  // Internal tool: keep every response, not only HTML pages, out of search engines.
  { key: "X-Robots-Tag", value: "noindex, nofollow" },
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
