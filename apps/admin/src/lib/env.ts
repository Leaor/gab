import { z } from "zod";

/**
 * Environment for the command centre.
 *
 * Every variable is optional so the app builds and starts with no configuration
 * at all; the /setup page then lists what is missing. Values are validated when
 * present, and error messages name the variable but never include its value.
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
  SUPABASE_SERVICE_ROLE_KEY: optionalString,
  RESEND_API_KEY: optionalString,
  ANTHROPIC_API_KEY: optionalString,
  GOOGLE_OAUTH_CLIENT_ID: optionalString,
  GOOGLE_OAUTH_CLIENT_SECRET: optionalString,
  CLOUDFLARE_API_TOKEN: optionalString,
  VERCEL_TOKEN: optionalString,
  /** Set by Vercel on every deployment. Not a secret. */
  VERCEL_GIT_COMMIT_SHA: optionalString,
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

/**
 * Safe to import anywhere, including client components. Each variable is read
 * with a literal `process.env.NAME` so that Next.js can inline it.
 */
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

/**
 * Server-only variables. Call this from server code only (Server Components,
 * Server Actions, Route Handlers). It refuses to run in a browser, where these
 * variables do not exist.
 */
export function getServerEnv(): ServerEnv {
  if (typeof window !== "undefined") {
    throw new Error(
      "getServerEnv() was called in the browser. Server variables stay on the server.",
    );
  }
  cachedServerEnv ??= parseEnv(serverSchema, process.env);
  return cachedServerEnv;
}

/**
 * The environment the integration checks should look at: the server's runtime
 * variables, with the NEXT_PUBLIC_* ones replaced by the values this build
 * actually uses (see the note about inlining above).
 */
export function getIntegrationEnv(): Record<string, string | undefined> {
  return {
    ...process.env,
    NEXT_PUBLIC_SUPABASE_URL: publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  };
}
