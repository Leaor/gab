import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const here = dirname(fileURLToPath(import.meta.url));

export const REPO_ROOT = resolve(here, "../../..");
export const MIGRATIONS_DIR = join(REPO_ROOT, "supabase", "migrations");
export const SHIM_PATH = resolve(here, "../sql/supabase-shim.sql");

export const DEFAULT_ADMIN_URL = "postgresql://postgres:postgres@127.0.0.1:5432/postgres";

/** Connection string of a superuser on a disposable PostgreSQL server. */
export function adminUrl(): string {
  return process.env.TEST_DATABASE_URL ?? DEFAULT_ADMIN_URL;
}

/**
 * True when TEST_DATABASE_URL points at the real Supabase Postgres image
 * (scripts/db/supabase-postgres.sh). The shim is then skipped: the roles, the
 * auth schema and the default privileges are Supabase's own.
 */
export function supabaseMode(): boolean {
  return process.env.DBN_TEST_SUPABASE === "1";
}

/** The database a Supabase project keeps everything in; cloned to build the test template. */
const SUPABASE_SOURCE_DATABASE = "postgres";
/** The role Supabase runs migrations as. It is not a superuser. */
const SUPABASE_MIGRATION_ROLE = "postgres";

export function urlForDatabase(database: string, base: string = adminUrl()): string {
  const url = new URL(base);
  url.pathname = `/${database}`;
  return url.toString();
}

export function listMigrations(): string[] {
  return readdirSync(MIGRATIONS_DIR)
    .filter((file) => file.endsWith(".sql"))
    .sort();
}

function assertSafeName(name: string): void {
  if (!/^[a-z_][a-z0-9_]{0,62}$/.test(name)) {
    throw new Error(`Unsafe database name: ${name}`);
  }
}

/**
 * Refuses to touch anything that looks like a hosted database. The shim and the
 * drop/create helpers are for local and CI servers only.
 */
function assertDisposableServer(url: string): void {
  const host = new URL(url).hostname;
  const local = ["127.0.0.1", "localhost", "::1", "postgres"].includes(host);
  if (!local && process.env.DBN_ALLOW_NONLOCAL_TEST_DB !== "1") {
    throw new Error(
      `Refusing to run test database setup against ${host}. ` +
        "Use a local or CI PostgreSQL server, never a hosted project.",
    );
  }
}

async function withClient<T>(url: string, fn: (client: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

/**
 * Applies every migration, in order. On stock PostgreSQL the Supabase shim is
 * applied first. On the Supabase image the migrations run as the `postgres`
 * role, exactly as `supabase db push` runs them.
 */
export async function applyMigrations(databaseUrl: string): Promise<string[]> {
  assertDisposableServer(databaseUrl);
  const files = listMigrations();
  await withClient(databaseUrl, async (client) => {
    if (supabaseMode()) {
      await client.query(`set role ${SUPABASE_MIGRATION_ROLE}`);
    } else {
      await client.query(readFileSync(SHIM_PATH, "utf8"));
    }
    for (const file of files) {
      const sql = readFileSync(join(MIGRATIONS_DIR, file), "utf8");
      try {
        await client.query("begin");
        await client.query(sql);
        await client.query("commit");
      } catch (error) {
        await client.query("rollback");
        const detail = error instanceof Error ? error.message : String(error);
        const position = (error as { position?: string }).position;
        let where = "";
        if (position) {
          const line = sql.slice(0, Number(position)).split("\n").length;
          where = ` (line ${line})`;
        }
        throw new Error(`Migration ${file} failed${where}: ${detail}`, { cause: error });
      }
    }
  });
  return files;
}

export async function dropDatabase(name: string): Promise<void> {
  assertSafeName(name);
  assertDisposableServer(adminUrl());
  await withClient(adminUrl(), async (client) => {
    await client.query(`drop database if exists ${name} with (force)`);
  });
}

/** Creates a database, optionally cloned from a template, and returns its URL. */
export async function createDatabase(name: string, template?: string): Promise<string> {
  assertSafeName(name);
  if (template) assertSafeName(template);
  assertDisposableServer(adminUrl());
  // A Supabase project's database belongs to the migration role.
  const owner = supabaseMode() ? ` owner ${SUPABASE_MIGRATION_ROLE}` : "";
  await withClient(adminUrl(), async (client) => {
    await client.query(`drop database if exists ${name} with (force)`);
    await client.query(`create database ${name}${template ? ` template ${template}` : ""}${owner}`);
  });
  return urlForDatabase(name);
}

/** Builds a fresh, fully migrated database and returns its URL. */
export async function buildMigratedDatabase(name: string): Promise<string> {
  const url = await createDatabase(name, supabaseMode() ? SUPABASE_SOURCE_DATABASE : undefined);
  await applyMigrations(url);
  return url;
}
