/**
 * Normalises the host a request arrived on so it can be matched against the
 * `domains` table: lower case, no port, no trailing dot, no leading "www.".
 * Returns null when the value is not a plausible public hostname.
 */
export function normalizeHostname(input: string | null | undefined): string | null {
  if (!input) return null;
  let host = input.trim().toLowerCase();
  if (!host) return null;

  // Strip a port ("example.com:3000") but leave bare IPv6 alone (rejected below anyway).
  const portMatch = /^([^:]+):\d+$/.exec(host);
  if (portMatch?.[1]) host = portMatch[1];

  host = host.replace(/\.$/, "");
  if (host.startsWith("www.")) host = host.slice(4);

  if (host.length === 0 || host.length > 253) return null;
  const labels = host.split(".");
  const labelPattern = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;
  if (!labels.every((label) => labelPattern.test(label))) return null;

  return host;
}

/** True for hosts that only make sense in development. */
export function isLocalHostname(host: string): boolean {
  return host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local");
}
