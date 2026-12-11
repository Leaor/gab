import {
  AGENTS,
  APPROVAL_ACTION_TYPES,
  LEAD_STAGES,
  PERMISSIONS,
  ROLES,
  ROLE_DEFINITIONS,
  ROLE_PERMISSIONS,
  SERVICE_CATALOG,
  WORKFLOWS,
  canTransition,
} from "@dbn/core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { supabaseMode } from "../src/index";
import { TestDatabase } from "./support/db";

let db: TestDatabase;

beforeAll(async () => {
  db = await TestDatabase.create("schema");
});
afterAll(async () => {
  await db.destroy();
});

describe("structural security invariants", () => {
  it("enables row-level security on every public table", async () => {
    const rows = await db.admin<{ tablename: string }>(
      "select tablename from pg_tables where schemaname = 'public' and not rowsecurity",
    );
    expect(rows.map((row) => row.tablename)).toEqual([]);
  });

  it("gives every public table at least one policy", async () => {
    const rows = await db.admin<{ tablename: string }>(
      `select t.tablename from pg_tables t
        where t.schemaname = 'public'
          and not exists (select 1 from pg_policies p
                           where p.schemaname = 'public' and p.tablename = t.tablename)`,
    );
    expect(rows.map((row) => row.tablename)).toEqual([]);
  });

  it("grants the anonymous role nothing on any table or sequence", async () => {
    const tables = await db.admin<{ relname: string }>(
      `select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname in ('public', 'private', 'authz') and c.relkind in ('r', 'v', 'm', 'S', 'p')
          and (has_table_privilege('anon', c.oid, 'select')
               or (c.relkind <> 'S' and (has_table_privilege('anon', c.oid, 'insert')
                 or has_table_privilege('anon', c.oid, 'update')
                 or has_table_privilege('anon', c.oid, 'delete'))))`,
    );
    expect(tables.map((row) => row.relname)).toEqual([]);
  });

  it("lets the anonymous role call only the three public website functions", async () => {
    const rows = await db.admin<{ name: string }>(
      `select n.nspname || '.' || p.proname as name
         from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname in ('public', 'authz', 'private')
          and has_schema_privilege('anon', n.oid, 'usage')
          and has_function_privilege('anon', p.oid, 'execute')
        order by 1`,
    );
    expect(rows.map((row) => row.name)).toEqual([
      "public.get_public_page",
      "public.get_public_site",
      "public.submit_quote_request",
    ]);
  });

  it("keeps the private schema out of reach of API roles", async () => {
    const rows = await db.admin<{ role: string }>(
      `select r as role from unnest(array['anon', 'authenticated']) r
        where has_schema_privilege(r, 'private', 'usage')`,
    );
    expect(rows).toEqual([]);
  });

  it("pins search_path on every function", async () => {
    const rows = await db.admin<{ name: string }>(
      `select n.nspname || '.' || p.proname as name
         from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname in ('public', 'authz', 'private')
          and (p.proconfig is null
               or not exists (select 1 from unnest(p.proconfig) c where c like 'search_path=%'))`,
    );
    expect(rows.map((row) => row.name)).toEqual([]);
  });

  it("makes business_id immutable on every business-owned table", async () => {
    // Tables protected another way, with the reason.
    const protectedOtherwise: Record<string, string> = {
      audit_log: "append-only: updates are rejected outright",
      lead_stage_history: "no update privilege for any API role; written by trigger only",
      memberships: "guard_membership rejects moving a membership",
      notifications: "users may only update read_at (column privilege)",
      automation_runs: "guard_automation_run rejects changing business_id",
    };
    const rows = await db.admin<{ table_name: string }>(
      `select c.table_name
         from information_schema.columns c
         join information_schema.tables t
           on t.table_schema = c.table_schema and t.table_name = c.table_name and t.table_type = 'BASE TABLE'
        where c.table_schema = 'public' and c.column_name = 'business_id'
          and not exists (
            select 1 from pg_trigger tg join pg_proc p on p.oid = tg.tgfoid
             where tg.tgrelid = ('public.' || c.table_name)::regclass
               and p.proname = 'prevent_business_id_change')
        order by 1`,
    );
    expect(rows.map((row) => row.table_name).sort()).toEqual(
      Object.keys(protectedOtherwise).sort(),
    );
  });

  it("stores no secrets: no column is named like a credential", async () => {
    const rows = await db.admin<{ col: string }>(
      `select table_name || '.' || column_name as col from information_schema.columns
        where table_schema = 'public'
          and column_name ~* '(password|secret|api_key|access_token|refresh_token|private_key)'
          and column_name <> 'secret_ref'`,
    );
    expect(rows.map((row) => row.col)).toEqual([]);
  });

  // Guards against the Supabase job silently falling back to the shim.
  it.runIf(supabaseMode())("runs on the real Supabase roles and auth schema", async () => {
    const row = await db.adminOne<{ mfa: boolean; owner: string; migrator_is_superuser: boolean }>(
      `select to_regclass('auth.mfa_factors') is not null as mfa,
              (select tableowner from pg_tables
                where schemaname = 'public' and tablename = 'businesses') as owner,
              (select rolsuper from pg_roles where rolname = 'postgres') as migrator_is_superuser`,
    );
    expect(row.mfa).toBe(true);
    expect(row.owner).toBe("postgres");
    expect(row.migrator_is_superuser).toBe(false);
  });
});

describe("reference data matches @dbn/core", () => {
  it("roles", async () => {
    const rows = await db.admin(
      "select role::text, label, description, scope, rank, requires_mfa from public.role_definitions order by rank desc, role",
    );
    const expected = ROLES.map((role) => ({
      role,
      label: ROLE_DEFINITIONS[role].label,
      description: ROLE_DEFINITIONS[role].description,
      scope: ROLE_DEFINITIONS[role].scope,
      rank: ROLE_DEFINITIONS[role].rank,
      requires_mfa: ROLE_DEFINITIONS[role].requiresMfa,
    })).sort((a, b) => b.rank - a.rank || a.role.localeCompare(b.role));
    expect(rows).toEqual(expected);
  });

  it("permissions and the role matrix", async () => {
    const permissions = await db.admin<{ key: string; scope: string }>(
      "select key, scope from public.permissions order by key",
    );
    expect(permissions).toEqual(
      Object.entries(PERMISSIONS)
        .map(([key, def]) => ({ key, scope: def.scope }))
        .sort((a, b) => a.key.localeCompare(b.key)),
    );

    const matrix = await db.admin<{ pair: string }>(
      "select role::text || ':' || permission as pair from public.role_permissions order by 1",
    );
    const expected = ROLES.flatMap((role) =>
      ROLE_PERMISSIONS[role].map((p) => `${role}:${p}`),
    ).sort();
    expect(matrix.map((row) => row.pair)).toEqual(expected);
  });

  it("service catalogue, approval types, agents and workflows", async () => {
    const services = await db.admin<{ key: string }>(
      "select key from public.service_catalog order by sort_order",
    );
    expect(services.map((row) => row.key)).toEqual(SERVICE_CATALOG.map((service) => service.key));

    const approvals = await db.admin<{ key: string; required_permission: string }>(
      "select key, required_permission from public.approval_action_types order by key",
    );
    expect(approvals).toEqual(
      Object.entries(APPROVAL_ACTION_TYPES)
        .map(([key, type]) => ({ key, required_permission: type.requiredPermission }))
        .sort((a, b) => a.key.localeCompare(b.key)),
    );

    const agents = await db.admin<{
      key: string;
      allowed_permissions: string[];
      proposes: string[];
    }>("select key, allowed_permissions, proposes from public.agents order by key");
    expect(agents).toEqual(
      AGENTS.map((agent) => ({
        key: agent.key,
        allowed_permissions: [...agent.permissions],
        proposes: [...agent.proposes],
      })).sort((a, b) => a.key.localeCompare(b.key)),
    );

    const workflows = await db.admin<{ key: string; agent_key: string; cadence: string }>(
      "select key, agent_key, cadence from public.automation_workflows order by key",
    );
    expect(workflows).toEqual(
      WORKFLOWS.map((w) => ({ key: w.key, agent_key: w.agent, cadence: w.cadence })).sort((a, b) =>
        a.key.localeCompare(b.key),
      ),
    );
  });

  it("ships every workflow switched off, except the one the fixtures enable", async () => {
    const rows = await db.admin<{ key: string }>(
      "select key from public.automation_workflows where enabled",
    );
    expect(rows.map((row) => row.key)).toEqual(["daily-lead-monitor"]);
  });

  it("lead stage transitions agree with canTransition() for all 81 pairs", async () => {
    const stages = await db.admin<{ stage: string }>(
      "select unnest(enum_range(null::public.lead_stage))::text as stage",
    );
    expect(stages.map((row) => row.stage)).toEqual([...LEAD_STAGES]);

    const rows = await db.admin<{ f: string; t: string; allowed: boolean }>(
      `select f::text, t::text, private.lead_transition_allowed(f, t) as allowed
         from unnest(enum_range(null::public.lead_stage)) f,
              unnest(enum_range(null::public.lead_stage)) t`,
    );
    expect(rows).toHaveLength(81);
    for (const row of rows) {
      expect(row.allowed, `${row.f} -> ${row.t}`).toBe(
        canTransition(row.f as (typeof LEAD_STAGES)[number], row.t as (typeof LEAD_STAGES)[number]),
      );
    }
  });
});
