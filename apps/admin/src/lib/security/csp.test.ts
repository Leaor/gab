import { describe, expect, it } from "vitest";
import { buildContentSecurityPolicy, createNonce } from "./csp";

function directive(policy: string, name: string): string {
  const match = policy.split("; ").find((part) => part.startsWith(`${name} `));
  if (!match) throw new Error(`No ${name} directive in: ${policy}`);
  return match;
}

describe("buildContentSecurityPolicy", () => {
  it("allows scripts only from this app and only with the response's nonce", () => {
    const policy = buildContentSecurityPolicy({ nonce: "abc123" });
    const scripts = directive(policy, "script-src");
    expect(scripts).toBe("script-src 'self' 'nonce-abc123' 'strict-dynamic'");
    expect(scripts).not.toContain("unsafe-inline");
    expect(scripts).not.toContain("unsafe-eval");
  });

  it("allows eval only in development", () => {
    const policy = buildContentSecurityPolicy({ nonce: "abc123", development: true });
    expect(directive(policy, "script-src")).toContain("'unsafe-eval'");
  });

  it("blocks framing, plugins, foreign form targets and base-tag hijacking", () => {
    const policy = buildContentSecurityPolicy({ nonce: "abc123" });
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).toContain("object-src 'none'");
    expect(policy).toContain("form-action 'self'");
    expect(policy).toContain("base-uri 'self'");
    expect(policy).toContain("default-src 'self'");
  });

  it("lets the browser call only this app when Supabase is not configured", () => {
    const policy = buildContentSecurityPolicy({ nonce: "abc123" });
    expect(directive(policy, "connect-src")).toBe("connect-src 'self'");
  });

  it("adds the Supabase origin, and its websocket origin, when configured", () => {
    const policy = buildContentSecurityPolicy({
      nonce: "abc123",
      supabaseUrl: "https://project.example.test/some/path",
    });
    expect(directive(policy, "connect-src")).toBe(
      "connect-src 'self' https://project.example.test wss://project.example.test",
    );

    const local = buildContentSecurityPolicy({
      nonce: "abc123",
      supabaseUrl: "http://127.0.0.1:54321",
    });
    expect(directive(local, "connect-src")).toBe(
      "connect-src 'self' http://127.0.0.1:54321 ws://127.0.0.1:54321",
    );
  });

  it("produces a single header line", () => {
    const policy = buildContentSecurityPolicy({ nonce: "abc123" });
    expect(policy).not.toMatch(/[\r\n]/);
  });
});

describe("createNonce", () => {
  it("returns a different base64 value each time", () => {
    const first = createNonce();
    const second = createNonce();
    expect(first).not.toBe(second);
    expect(first).toMatch(/^[A-Za-z0-9+/]+=*$/);
    expect(first.length).toBeGreaterThanOrEqual(32);
  });
});
