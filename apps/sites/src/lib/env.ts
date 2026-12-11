import { z } from "zod";

/**
 * Environment for the website engine.
 *
 * Every variable is optional so the app builds and starts with no
 * configuration; without Supabase it simply has no websites to serve, and
 * every request gets the neutral "not available" page. Error messages name the
 * variable but never include its value.
 *
 * NEXT_PUBLIC_* variables are inlined by Next.js when the app is BUILT, on the
 * server as well as in the browser. Changing them needs a rebuild or redeploy.
 */

export const APP_ENVIRONMENTS = ["development", "staging", "production"] as const;
export type AppEnvironment = (typeof APP_ENVIRONMENTS)[number];

/** `NAME=` in an env file means "not set". */
function blankToUndefined(value: unknown): unknown {
  return typeof value === "string" && value.trim() === "" ? undefined : value;
}

const optionalString = z.preprocess(blankToUndefined, z.string().optional());

const publicSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.preprocess(
    blankToUndefined,
    z.url({ protocol: /^https?$/, error: "must be an http(s) URL" }).optional(),
  ),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: optionalString,
  NEXT_PUBLIC_APP_ENV: z.preprocess(
    blankToUndefined,
    z
      .enum(APP_ENVIRONMENTS, { error: "must be development, staging or production" })
      .default("development"),
  ),
});

const serverSchema = z.object({
  /**
   * Presented to the database's submit_quote_request function with every quote
   * request, so only this server can create leads. The database stores only its
   * SHA-256. Unused until the quote form is built in Phase 2.
   */
  LEAD_INTAKE_TOKEN: optionalString,
  /**
   * Development only: the tenant hostname to render when the request arrives
   * on a local hostname such as localhost. Ignored for any other request.
   * Deliberately not validated here, so a typo can never take the sites down;
   * an unusable value is simply ignored (see resolveHostname in tenant.ts).
   */
  SITE_HOSTNAME_OVERRIDE: optionalString,
});

export type PublicEnv = z.infer<typeof publicSchema>;
export type ServerEnv = z.infer<typeof serverSchema>;

function parseEnv<Schema extends z.ZodType>(
  schema: Schema,
  input: Record<string, string | undefined>,
): z.infer<Schema> {
  const result = schema.safeParse(input);
  if (!result.success) {
    // Variable names and the reason only. Never the value.
    const problems = result.error.issues
      .map((issue) => `${issue.path.join(".")} ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${problems}`);
  }
  return result.data;
}

/** Each variable is read with a literal `process.env.NAME` so that Next.js can inline it. */
export const publicEnv: PublicEnv = parseEnv(publicSchema, {
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  NEXT_PUBLIC_APP_ENV: process.env.NEXT_PUBLIC_APP_ENV,
});

export function isSupabaseConfigured(): boolean {
  return Boolean(publicEnv.NEXT_PUBLIC_SUPABASE_URL && publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}

/** The Supabase URL and anon key. Throws when either is missing: check `isSupabaseConfigured()` first. */
export function getSupabaseConfig(): { url: string; anonKey: string } {
  const url = publicEnv.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new Error(
      "Supabase is not configured: set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.",
    );
  }
  return { url, anonKey };
}

let cachedServerEnv: ServerEnv | undefined;

/** Server-only variables. Refuses to run in a browser, where they do not exist. */
export function getServerEnv(): ServerEnv {
  if (typeof window !== "undefined") {
    throw new Error(
      "getServerEnv() was called in the browser. Server variables stay on the server.",
    );
  }
  cachedServerEnv ??= parseEnv(serverSchema, process.env);
  return cachedServerEnv;
}
