import { afterEach, describe, expect, it, vi } from "vitest";
import { getIntegrationStatuses, type IntegrationStatus } from "./integrations";

// Obviously fake values: unique strings so a leak into the output is detectable.
const FULL_ENV = {
  NEXT_PUBLIC_SUPABASE_URL: "https://fake-project.example.test",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "fake-anon-key-value",
  SUPABASE_SERVICE_ROLE_KEY: "fake-service-role-value",
  RESEND_API_KEY: "fake-resend-value",
  ANTHROPIC_API_KEY: "fake-anthropic-value",
  GOOGLE_OAUTH_CLIENT_ID: "fake-google-client-id-value",
  GOOGLE_OAUTH_CLIENT_SECRET: "fake-google-client-secret-value",
  CLOUDFLARE_API_TOKEN: "fake-cloudflare-value",
  VERCEL_TOKEN: "fake-vercel-value",
} as const;

function byKey(statuses: IntegrationStatus[], key: IntegrationStatus["key"]): IntegrationStatus {
  const status = statuses.find((candidate) => candidate.key === key);
  if (!status) throw new Error(`No status for ${key}`);
  return status;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("getIntegrationStatuses", () => {
  it("reports every integration, each exactly once", () => {
    const keys = getIntegrationStatuses({}).map((status) => status.key);
    expect([...keys].sort()).toEqual(
      ["anthropic", "cloudflare", "google_oauth", "resend", "supabase", "vercel"].sort(),
    );
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("returns exactly the documented fields and nothing else", () => {
    for (const status of getIntegrationStatuses(FULL_ENV)) {
      expect(Object.keys(status).sort()).toEqual(
        ["configured", "key", "missing", "name", "phase", "purpose"].sort(),
      );
      expect(typeof status.name).toBe("string");
      expect(status.name.length).toBeGreaterThan(0);
      expect(status.purpose.length).toBeGreaterThan(0);
      expect(Number.isInteger(status.phase)).toBe(true);
      expect(status.phase).toBeGreaterThanOrEqual(0);
    }
  });

  it("marks everything as not configured when no variables are set", () => {
    const statuses = getIntegrationStatuses({});
    expect(statuses.every((status) => !status.configured)).toBe(true);
    expect(byKey(statuses, "supabase").missing).toEqual([
      "NEXT_PUBLIC_SUPABASE_URL",
      "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    ]);
    expect(byKey(statuses, "resend").missing).toEqual(["RESEND_API_KEY"]);
    expect(byKey(statuses, "google_oauth").missing).toEqual([
      "GOOGLE_OAUTH_CLIENT_ID",
      "GOOGLE_OAUTH_CLIENT_SECRET",
    ]);
    expect(byKey(statuses, "anthropic").missing).toEqual(["ANTHROPIC_API_KEY"]);
    expect(byKey(statuses, "cloudflare").missing).toEqual(["CLOUDFLARE_API_TOKEN"]);
    expect(byKey(statuses, "vercel").missing).toEqual(["VERCEL_TOKEN"]);
  });

  it("marks everything as configured when every variable is set", () => {
    const statuses = getIntegrationStatuses(FULL_ENV);
    expect(statuses.every((status) => status.configured)).toBe(true);
    expect(statuses.every((status) => status.missing.length === 0)).toBe(true);
  });

  it("needs every variable of an integration, and names only the missing ones", () => {
    const statuses = getIntegrationStatuses({
      NEXT_PUBLIC_SUPABASE_URL: FULL_ENV.NEXT_PUBLIC_SUPABASE_URL,
      GOOGLE_OAUTH_CLIENT_SECRET: FULL_ENV.GOOGLE_OAUTH_CLIENT_SECRET,
    });
    expect(byKey(statuses, "supabase")).toMatchObject({
      configured: false,
      missing: ["NEXT_PUBLIC_SUPABASE_ANON_KEY"],
    });
    expect(byKey(statuses, "google_oauth")).toMatchObject({
      configured: false,
      missing: ["GOOGLE_OAUTH_CLIENT_ID"],
    });
  });

  it("treats blank and whitespace-only values as missing", () => {
    const statuses = getIntegrationStatuses({
      ...FULL_ENV,
      RESEND_API_KEY: "",
      VERCEL_TOKEN: "   ",
      ANTHROPIC_API_KEY: undefined,
    });
    expect(byKey(statuses, "resend").configured).toBe(false);
    expect(byKey(statuses, "vercel").configured).toBe(false);
    expect(byKey(statuses, "anthropic").configured).toBe(false);
    expect(byKey(statuses, "cloudflare").configured).toBe(true);
  });

  it("does not need the optional service role key for Supabase to count as configured", () => {
    const statuses = getIntegrationStatuses({
      NEXT_PUBLIC_SUPABASE_URL: FULL_ENV.NEXT_PUBLIC_SUPABASE_URL,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: FULL_ENV.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    });
    expect(byKey(statuses, "supabase")).toMatchObject({ configured: true, missing: [] });
  });

  it("never includes a variable's value in what it returns", () => {
    const serialised = JSON.stringify(getIntegrationStatuses(FULL_ENV));
    for (const value of Object.values(FULL_ENV)) {
      expect(serialised).not.toContain(value);
    }

    const partial = JSON.stringify(
      getIntegrationStatuses({ GOOGLE_OAUTH_CLIENT_ID: FULL_ENV.GOOGLE_OAUTH_CLIENT_ID }),
    );
    expect(partial).not.toContain(FULL_ENV.GOOGLE_OAUTH_CLIENT_ID);
  });

  it("never writes to the console", () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((method) =>
      vi.spyOn(console, method).mockImplementation(() => undefined),
    );
    getIntegrationStatuses(FULL_ENV);
    getIntegrationStatuses({});
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });

  it("ignores unrelated variables and leaves the input untouched", () => {
    const env = Object.freeze({ PATH: "/usr/bin", SOMETHING_ELSE: "x", ...FULL_ENV });
    const before = JSON.stringify(env);
    expect(() => getIntegrationStatuses(env)).not.toThrow();
    expect(JSON.stringify(env)).toBe(before);
  });

  it("is a pure function of its input", () => {
    expect(getIntegrationStatuses(FULL_ENV)).toEqual(getIntegrationStatuses(FULL_ENV));
    expect(getIntegrationStatuses({})).toEqual(getIntegrationStatuses({}));
  });

  it("takes each phase from the section registry", () => {
    const statuses = getIntegrationStatuses({});
    // Supabase is needed before anything else can be built on top of it.
    const supabasePhase = byKey(statuses, "supabase").phase;
    for (const status of statuses) {
      expect(status.phase).toBeGreaterThanOrEqual(supabasePhase);
    }
  });
});
