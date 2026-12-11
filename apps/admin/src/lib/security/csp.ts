export interface ContentSecurityPolicyOptions {
  /** A fresh random value for this one response. */
  nonce: string;
  /** The Supabase project URL, when configured: the only other origin the browser may call. */
  supabaseUrl?: string;
  /** `next dev` needs `eval` for React's development tooling. Never set in production. */
  development?: boolean;
}

/**
 * The Content-Security-Policy for one HTML response.
 *
 * Scripts must carry this response's nonce (Next.js adds it to its own scripts
 * when it sees the policy on the request), so injected markup cannot run code.
 * `strict-dynamic` lets those trusted scripts load the chunks they need.
 *
 * Styles allow 'unsafe-inline'. The dialog and menu primitives (Radix) insert
 * style elements and attributes at runtime, and a nonce cannot cover style
 * attributes. Inline styles cannot run code, so this is the usual trade.
 */
export function buildContentSecurityPolicy({
  nonce,
  supabaseUrl,
  development = false,
}: ContentSecurityPolicyOptions): string {
  const connectSources = ["'self'"];
  if (supabaseUrl) {
    const { origin } = new URL(supabaseUrl);
    // https → wss (and http → ws for a local Supabase), for realtime in later phases.
    connectSources.push(origin, origin.replace(/^http/, "ws"));
  }

  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${development ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src ${connectSources.join(" ")}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ];

  return directives.join("; ");
}

/** A random, single-use value for the policy above. */
export function createNonce(): string {
  return btoa(crypto.randomUUID());
}
