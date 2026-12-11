import { createHash } from "node:crypto";
import pg from "pg";
import { createDatabase, dropDatabase } from "../../src/index";
import { TEMPLATE_DB } from "./global-setup";

export const INTAKE_TOKEN = "test-intake-token-0123456789abcdef0123456789";

function md5Uuid(value: string): string {
  const hex = createHash("md5").update(value).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Same ids as test_fixtures.uid() / test_fixtures.bid() in fixtures.sql. */
export const userId = (label: string): string => md5Uuid(`user:${label}`);
export const businessId = (label: string): string => md5Uuid(`business:${label}`);

export const ALPHA = businessId("alpha");
export const BRAVO = businessId("bravo");

export type UserLabel =
  | "owner"
  | "partner"
  | "admin_portfolio"
  | "marketer_portfolio"
  | "readonly_portfolio"
  | "admin_alpha"
  | "developer_alpha"
  | "marketer_alpha"
  | "operator_alpha"
  | "readonly_alpha"
  | "admin_bravo"
  | "operator_bravo"
  | "outsider";

export interface SessionOptions {
  /** Authenticator assurance level in the JWT. Defaults to aal2 (second factor passed). */
  aal?: "aal1" | "aal2";
  /** Identify the session as an automation agent (sets app.agent_key). */
  agentKey?: string;
}

export class TestDatabase {
  private constructor(
    readonly name: string,
    readonly pool: pg.Pool,
  ) {}

  /** Clones the migrated template into a database private to one test file. */
  static async create(label: string): Promise<TestDatabase> {
    const name = `dbn_test_${label.replace(/[^a-z0-9]/g, "_")}`;
    const url = await createDatabase(name, TEMPLATE_DB);
    return new TestDatabase(name, new pg.Pool({ connectionString: url, max: 4 }));
  }

  async destroy(): Promise<void> {
    await this.pool.end();
    await dropDatabase(this.name);
  }

  /** Runs a query as the database superuser (bypasses row-level security). */
  async admin<R extends pg.QueryResultRow = pg.QueryResultRow>(
    sql: string,
    params: readonly unknown[] = [],
  ): Promise<R[]> {
    const result = await this.pool.query<R>(sql, [...params]);
    return result.rows;
  }

  /** Runs a query as the superuser and returns its first row, failing if there is none. */
  async adminOne<R extends pg.QueryResultRow = pg.QueryResultRow>(
    sql: string,
    params: readonly unknown[] = [],
  ): Promise<R> {
    const [row] = await this.admin<R>(sql, params);
    if (!row) throw new Error(`Expected a row from: ${sql}`);
    return row;
  }

  private async session<T>(
    role: "anon" | "authenticated" | "service_role",
    claims: Record<string, unknown>,
    options: SessionOptions,
    fn: (q: Query) => Promise<T>,
    commit: boolean,
  ): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query("begin");
      // Exactly what PostgREST does for each API request.
      await client.query("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify(claims),
      ]);
      if (options.agentKey) {
        await client.query("select set_config('app.agent_key', $1, true)", [options.agentKey]);
      }
      await client.query(`set local role ${role}`);
      const query: Query = async (sql, params = []) => {
        // A savepoint per statement lets a test observe a denial and carry on.
        await client.query("savepoint s");
        try {
          const result = await client.query(sql, [...params]);
          await client.query("release savepoint s");
          return result;
        } catch (error) {
          await client.query("rollback to savepoint s");
          throw error;
        }
      };
      const value = await fn(query);
      await client.query(commit ? "commit" : "rollback");
      return value;
    } catch (error) {
      await client.query("rollback").catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  /** Runs `fn` as a signed-in user. Changes are rolled back unless `commit` is set. */
  as<T>(
    label: UserLabel,
    fn: (q: Query) => Promise<T>,
    options: SessionOptions & { commit?: boolean } = {},
  ): Promise<T> {
    const claims = { sub: userId(label), role: "authenticated", aal: options.aal ?? "aal2" };
    return this.session("authenticated", claims, options, fn, options.commit ?? false);
  }

  /** Runs `fn` as an anonymous visitor holding only the public API key. */
  asAnon<T>(fn: (q: Query) => Promise<T>, options: { commit?: boolean } = {}): Promise<T> {
    return this.session("anon", { role: "anon" }, {}, fn, options.commit ?? false);
  }

  /** Runs `fn` as trusted server code holding the service-role key. */
  asService<T>(
    fn: (q: Query) => Promise<T>,
    options: SessionOptions & { commit?: boolean } = {},
  ): Promise<T> {
    return this.session(
      "service_role",
      { role: "service_role" },
      options,
      fn,
      options.commit ?? false,
    );
  }
}

export type Query = (sql: string, params?: readonly unknown[]) => Promise<pg.QueryResult>;

export async function count(
  q: Query,
  sql: string,
  params: readonly unknown[] = [],
): Promise<number> {
  const result = await q(`select count(*)::int as n from (${sql}) t`, params);
  return (result.rows[0] as { n: number }).n;
}

/** Resolves with the SQLSTATE of the error a statement raises, or null if it succeeds. */
export async function sqlState(promise: Promise<unknown>): Promise<string | null> {
  try {
    await promise;
    return null;
  } catch (error) {
    return (error as { code?: string }).code ?? "unknown";
  }
}

export const DENIED = "42501";
