import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ALPHA, BRAVO, DENIED, TestDatabase, count, sqlState } from "./support/db";

/**
 * The central promise of the platform: a person with access to one business
 * can never see or change another business's records. This suite discovers
 * every table with a business_id column, so a table added later is covered
 * automatically, and it fails if the fixtures do not populate the new table.
 */

let db: TestDatabase;
let tables: string[] = [];

/** Columns that cannot be supplied on insert. */
let generatedColumns: Record<string, string[]> = {};

beforeAll(async () => {
  db = await TestDatabase.create("isolation");
  const rows = await db.admin<{ table_name: string }>(
    `select c.table_name
       from information_schema.columns c
       join information_schema.tables t
         on t.table_schema = c.table_schema and t.table_name = c.table_name and t.table_type = 'BASE TABLE'
      where c.table_schema = 'public' and c.column_name = 'business_id'
      order by 1`,
  );
  tables = rows.map((row) => row.table_name);

  const generated = await db.admin<{ table_name: string; column_name: string }>(
    `select table_name, column_name from information_schema.columns
      where table_schema = 'public' and (is_generated = 'ALWAYS' or identity_generation = 'ALWAYS')`,
  );
  generatedColumns = {};
  for (const row of generated) {
    (generatedColumns[row.table_name] ??= []).push(row.column_name);
  }
});

afterAll(async () => {
  await db.destroy();
});

// Tables whose rows are not visible through a business permission.
const NOT_VISIBLE_BY_BUSINESS_ROLE = new Set(["notifications"]);

describe("business isolation", () => {
  it("covers a meaningful number of tables", () => {
    expect(tables.length).toBeGreaterThanOrEqual(45);
  });

  it("has fixture rows for both businesses in every business-owned table", async () => {
    for (const table of tables) {
      const rows = await db.admin<{ a: number; b: number }>(
        `select count(*) filter (where business_id = $1)::int as a,
                count(*) filter (where business_id = $2)::int as b
           from public.${table}`,
        [ALPHA, BRAVO],
      );
      expect(rows[0]?.a, `${table}: no fixture row for business A`).toBeGreaterThan(0);
      expect(rows[0]?.b, `${table}: no fixture row for business B`).toBeGreaterThan(0);
    }
  });

  it("shows an administrator of business A their own rows and none of business B's", async () => {
    await db.as("admin_alpha", async (q) => {
      for (const table of tables) {
        const other = await count(q, `select 1 from public.${table} where business_id = $1`, [
          BRAVO,
        ]);
        expect(other, `${table}: leaked rows of business B`).toBe(0);

        if (NOT_VISIBLE_BY_BUSINESS_ROLE.has(table)) continue;
        const own = await count(q, `select 1 from public.${table} where business_id = $1`, [ALPHA]);
        expect(own, `${table}: administrator cannot see own business rows`).toBeGreaterThan(0);
      }
    });
  });

  it("does not let an administrator of business A change or delete business B's rows", async () => {
    await db.as("admin_alpha", async (q) => {
      for (const table of tables) {
        for (const statement of [
          `update public.${table} set business_id = business_id where business_id = $1`,
          `delete from public.${table} where business_id = $1`,
        ]) {
          let affected: number | null = 0;
          const state = await sqlState(
            q(statement, [BRAVO]).then((result) => {
              affected = result.rowCount;
            }),
          );
          // Either row-level security hides the rows (0 affected) or the role
          // has no such privilege on the table at all.
          if (state === null) {
            expect(affected, `${table}: ${statement}`).toBe(0);
          } else {
            expect(state, `${table}: ${statement}`).toBe(DENIED);
          }
        }
      }
    });

    // Nothing was actually removed.
    for (const table of tables) {
      const rows = await db.admin<{ n: number }>(
        `select count(*)::int as n from public.${table} where business_id = $1`,
        [BRAVO],
      );
      expect(rows[0]?.n, table).toBeGreaterThan(0);
    }
  });

  it("does not let an administrator of business A insert rows into business B", async () => {
    for (const table of tables) {
      const skip = new Set(["id", ...(generatedColumns[table] ?? [])]);
      const columns = (
        await db.admin<{ column_name: string }>(
          `select column_name from information_schema.columns
            where table_schema = 'public' and table_name = $1 order by ordinal_position`,
          [table],
        )
      )
        .map((row) => row.column_name)
        .filter((column) => !skip.has(column));

      const [source] = await db.admin<{ row: Record<string, unknown> }>(
        `select to_jsonb(t) as row from public.${table} t where business_id = $1 limit 1`,
        [BRAVO],
      );
      expect(source, table).toBeDefined();

      const list = columns.map((column) => `"${column}"`).join(", ");
      const state = await db.as("admin_alpha", (q) =>
        sqlState(
          q(
            `insert into public.${table} (${list})
             select ${list} from jsonb_populate_record(null::public.${table}, $1::jsonb)`,
            [JSON.stringify(source?.row)],
          ),
        ),
      );
      expect(state, `${table}: insert into business B was not denied`).toBe(DENIED);
    }
  });

  // Positive control for the test above: the same statement run by business B's
  // own administrator is not refused for lack of permission, which shows the
  // denial above came from tenancy and not from a malformed statement.
  it("lets business B's own administrator past the permission check for the same inserts", async () => {
    const neverInsertableByUsers = new Set([
      "audit_log",
      "lead_stage_history",
      "automation_runs",
      "approval_requests",
      "notifications",
      // An administrator cannot grant the administrator role (same rank).
      "memberships",
    ]);
    for (const table of tables) {
      if (neverInsertableByUsers.has(table)) continue;
      const skip = new Set(["id", ...(generatedColumns[table] ?? [])]);
      const columns = (
        await db.admin<{ column_name: string }>(
          `select column_name from information_schema.columns
            where table_schema = 'public' and table_name = $1 order by ordinal_position`,
          [table],
        )
      )
        .map((row) => row.column_name)
        .filter((column) => !skip.has(column));
      const [source] = await db.admin<{ row: Record<string, unknown> }>(
        `select to_jsonb(t) as row from public.${table} t where business_id = $1 limit 1`,
        [BRAVO],
      );
      const list = columns.map((column) => `"${column}"`).join(", ");
      const state = await db.as("admin_bravo", (q) =>
        sqlState(
          q(
            `insert into public.${table} (${list})
             select ${list} from jsonb_populate_record(null::public.${table}, $1::jsonb)`,
            [JSON.stringify(source?.row)],
          ),
        ),
      );
      // Success, or a duplicate-key error from cloning a unique row: both mean
      // the permission check passed.
      expect([null, "23505"], `${table}: got ${state}`).toContain(state);
    }
  });

  it("shows someone with no memberships nothing at all", async () => {
    const all = (
      await db.admin<{ tablename: string }>(
        "select tablename from pg_tables where schemaname = 'public'",
      )
    ).map((row) => row.tablename);
    // Reference tables are readable by any signed-in user by design.
    const reference = new Set([
      "role_definitions",
      "permissions",
      "role_permissions",
      "service_catalog",
      "approval_action_types",
    ]);
    await db.as("outsider", async (q) => {
      for (const table of all) {
        if (reference.has(table)) continue;
        const where = table === "profiles" ? "where id <> auth.uid()" : "";
        const state = await sqlState(q(`select 1 from public.${table} ${where} limit 1`));
        if (state !== null) {
          expect(state, table).toBe(DENIED);
          continue;
        }
        expect(await count(q, `select 1 from public.${table} ${where}`), table).toBe(0);
      }
    });
  });

  it("denies an anonymous visitor every table", async () => {
    const all = (
      await db.admin<{ tablename: string }>(
        "select tablename from pg_tables where schemaname = 'public'",
      )
    ).map((row) => row.tablename);
    await db.asAnon(async (q) => {
      for (const table of all) {
        expect(await sqlState(q(`select 1 from public.${table} limit 1`)), table).toBe(DENIED);
      }
      expect(await sqlState(q("select * from private.intake_tokens"))).toBe(DENIED);
    });
  });

  it("gives a portfolio-wide administrator both businesses", async () => {
    await db.as("admin_portfolio", async (q) => {
      for (const table of tables) {
        if (NOT_VISIBLE_BY_BUSINESS_ROLE.has(table)) continue;
        expect(
          await count(q, `select 1 from public.${table} where business_id = $1`, [BRAVO]),
          table,
        ).toBeGreaterThan(0);
        expect(
          await count(q, `select 1 from public.${table} where business_id = $1`, [ALPHA]),
          table,
        ).toBeGreaterThan(0);
      }
    });
  });

  it("refuses to move a record from one business to another, even for an owner", async () => {
    await db.as("owner", async (q) => {
      for (const table of ["leads", "customers", "estimates", "jobs", "site_pages", "expenses"]) {
        const state = await sqlState(
          q(`update public.${table} set business_id = $1 where business_id = $2`, [BRAVO, ALPHA]),
        );
        expect(state, table).not.toBeNull();
      }
    });
  });

  it("refuses a child row that points at a parent in another business", async () => {
    const [customerB] = await db.admin<{ id: string }>(
      "select id from public.customers where business_id = $1",
      [BRAVO],
    );
    // Even trusted server code cannot create the cross-business link.
    const state = await db.asService((q) =>
      sqlState(
        q(
          `insert into public.leads (business_id, customer_id, contact_name)
           values ($1, $2, 'Cross-linked')`,
          [ALPHA, customerB?.id],
        ),
      ),
    );
    expect(state).toBe("23503");
  });
});
