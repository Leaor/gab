import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ALPHA, BRAVO, DENIED, TestDatabase, count, sqlState, userId } from "./support/db";

let db: TestDatabase;

beforeAll(async () => {
  db = await TestDatabase.create("access");
});
afterAll(async () => {
  await db.destroy();
});

describe("roles", () => {
  it("lets a business operator work the CRM of their own business only", async () => {
    await db.as("operator_alpha", async (q) => {
      expect(await count(q, "select 1 from public.leads")).toBe(1);
      expect(await count(q, "select 1 from public.customers")).toBe(1);
      const updated = await q(
        "update public.leads set stage = 'contacted' where business_id = $1",
        [ALPHA],
      );
      expect(updated.rowCount).toBe(1);
      // Reads finance, but cannot record it.
      expect(await count(q, "select 1 from public.revenue_entries")).toBe(1);
      expect(
        await sqlState(
          q(
            "insert into public.expenses (business_id, category, amount, incurred_on) values ($1, 'fuel', 50, current_date)",
            [ALPHA],
          ),
        ),
      ).toBe(DENIED);
      // No administration.
      expect(await count(q, "select 1 from public.audit_log")).toBe(0);
      expect(await count(q, "select 1 from public.agents")).toBe(0);
      expect(await count(q, "select 1 from public.system_settings")).toBe(0);
      expect(await count(q, "select 1 from public.portfolio_expenses")).toBe(0);
    });
  });

  it("keeps a developer away from customers, leads and finances", async () => {
    await db.as("developer_alpha", async (q) => {
      for (const table of [
        "leads",
        "customers",
        "estimates",
        "jobs",
        "revenue_entries",
        "expenses",
        "audit_log",
      ]) {
        expect(await count(q, `select 1 from public.${table}`), table).toBe(0);
      }
      expect(await count(q, "select 1 from public.sites")).toBe(1);
      const updated = await q(
        "update public.domains set notes = 'DNS moved to Cloudflare' where business_id = $1",
        [ALPHA],
      );
      expect(updated.rowCount).toBe(1);
    });
  });

  it("lets a marketing manager read leads for attribution but not change them", async () => {
    await db.as("marketer_alpha", async (q) => {
      expect(await count(q, "select 1 from public.leads")).toBe(1);
      expect((await q("update public.leads set stage = 'contacted'")).rowCount).toBe(0);
      expect(await count(q, "select 1 from public.customers")).toBe(0);
      expect(await count(q, "select 1 from public.revenue_entries")).toBe(0);
      expect((await q("update public.seo_keywords set priority = 1")).rowCount).toBe(1);
    });
  });

  it("gives a read-only user no customer data, no finances and no writes", async () => {
    await db.as("readonly_alpha", async (q) => {
      expect(await count(q, "select 1 from public.businesses")).toBe(1);
      expect(await count(q, "select 1 from public.sites")).toBe(1);
      expect(await count(q, "select 1 from public.seo_keywords")).toBe(1);
      // Jobs carry site addresses and contract values; estimates carry prices.
      for (const table of [
        "leads",
        "customers",
        "estimates",
        "jobs",
        "revenue_entries",
        "expenses",
        "audit_log",
      ]) {
        expect(await count(q, `select 1 from public.${table}`), table).toBe(0);
      }
      expect((await q("update public.seo_keywords set priority = 1")).rowCount).toBe(0);
      expect((await q("update public.businesses set name = 'changed'")).rowCount).toBe(0);
      expect(
        await sqlState(
          q("insert into public.tasks (business_id, title) values ($1, 'x task')", [ALPHA]),
        ),
      ).toBe(DENIED);
    });
  });

  it("does not give a business-scoped administrator portfolio-level records", async () => {
    await db.as("admin_alpha", async (q) => {
      expect(await count(q, "select 1 from public.tasks where business_id is null")).toBe(0);
      expect(
        await count(q, "select 1 from public.approval_requests where business_id is null"),
      ).toBe(0);
      expect(await count(q, "select 1 from public.portfolio_expenses")).toBe(0);
      expect(await count(q, "select 1 from public.agents")).toBe(0);
      expect(await count(q, "select 1 from public.businesses")).toBe(1);
    });
    await db.as("admin_portfolio", async (q) => {
      expect(await count(q, "select 1 from public.tasks where business_id is null")).toBe(1);
      expect(await count(q, "select 1 from public.portfolio_expenses")).toBe(1);
      expect(await count(q, "select 1 from public.agents")).toBe(11);
      expect(await count(q, "select 1 from public.businesses")).toBe(2);
    });
  });

  it("answers has_permission() the same way the policies do", async () => {
    await db.as("operator_alpha", async (q) => {
      const check = async (business: string | null, permission: string) =>
        (await q("select public.has_permission($1, $2) as ok", [business, permission])).rows[0].ok;
      expect(await check(ALPHA, "lead.manage")).toBe(true);
      expect(await check(BRAVO, "lead.manage")).toBe(false);
      expect(await check(null, "lead.manage")).toBe(false);
      expect(await check(ALPHA, "finance.manage")).toBe(false);
    });
  });
});

describe("second factor", () => {
  it("ignores privileged roles until the session has passed a second factor", async () => {
    for (const label of ["owner", "partner", "admin_portfolio", "admin_alpha"] as const) {
      await db.as(
        label,
        async (q) => {
          expect(await count(q, "select 1 from public.businesses"), label).toBe(0);
          expect(await count(q, "select 1 from public.leads"), label).toBe(0);
          // They can still see their own profile and membership, so the app can ask for the code.
          expect(await count(q, "select 1 from public.profiles")).toBe(1);
          expect(await count(q, "select 1 from public.memberships")).toBe(1);
        },
        { aal: "aal1" },
      );
    }
    await db.as("owner", async (q) => {
      expect(await count(q, "select 1 from public.businesses")).toBe(2);
    });
  });

  it("does not ask roles without that requirement for a second factor", async () => {
    await db.as(
      "operator_alpha",
      async (q) => {
        expect(await count(q, "select 1 from public.leads")).toBe(1);
      },
      { aal: "aal1" },
    );
  });

  it("only lets someone with settings.manage change the enforcement setting, and audits it", async () => {
    const sql =
      "update public.system_settings set value = 'false'::jsonb where key = 'security.enforce_mfa'";
    await db.as("admin_portfolio", async (q) => {
      expect((await q(sql)).rowCount).toBe(0);
    });
    await db.as("developer_alpha", async (q) => {
      expect((await q(sql)).rowCount).toBe(0);
    });
    await db.as("owner", async (q) => {
      expect((await q(sql)).rowCount).toBe(1);
      const audit = await q(
        "select actor_id, new_data from public.audit_log where entity_table = 'system_settings' and entity_id = 'security.enforce_mfa' and action = 'update'",
      );
      expect(audit.rows).toHaveLength(1);
      expect(audit.rows[0].actor_id).toBe(userId("owner"));
    });
  });
});

describe("managing access", () => {
  const grant = (user: string, business: string | null, role: string) =>
    [
      "insert into public.memberships (user_id, business_id, role) values ($1, $2, $3)",
      [userId(user), business, role],
    ] as const;

  it("lets an administrator add lower-ranked people to their own business only", async () => {
    await db.as("admin_alpha", async (q) => {
      expect(await sqlState(q(...grant("outsider", ALPHA, "business_operator")))).toBeNull();
      const created = await q("select created_by from public.memberships where user_id = $1", [
        userId("outsider"),
      ]);
      expect(created.rows[0].created_by).toBe(userId("admin_alpha"));
    });
    await db.as("admin_alpha", async (q) => {
      expect(await sqlState(q(...grant("outsider", BRAVO, "business_operator")))).toBe(DENIED);
      expect(await sqlState(q(...grant("outsider", null, "read_only")))).toBe(DENIED);
    });
  });

  it("stops anyone granting a role at or above their own", async () => {
    await db.as("admin_alpha", async (q) => {
      expect(await sqlState(q(...grant("outsider", ALPHA, "administrator")))).toBe(DENIED);
    });
    await db.as("admin_portfolio", async (q) => {
      expect(await sqlState(q(...grant("outsider", null, "administrator")))).toBe(DENIED);
      expect(await sqlState(q(...grant("outsider", null, "business_partner")))).toBe(DENIED);
      expect(await sqlState(q(...grant("outsider", null, "owner")))).toBe(DENIED);
      expect(await sqlState(q(...grant("outsider", null, "developer")))).toBeNull();
    });
    await db.as("partner", async (q) => {
      expect(await sqlState(q(...grant("outsider", null, "owner")))).toBe(DENIED);
      expect(await sqlState(q(...grant("outsider", null, "business_partner")))).toBe(DENIED);
      expect(await sqlState(q(...grant("outsider", null, "administrator")))).toBeNull();
    });
    await db.as("owner", async (q) => {
      expect(await sqlState(q(...grant("outsider", null, "owner")))).toBeNull();
    });
  });

  it("stops people without user.manage from touching memberships", async () => {
    for (const label of [
      "operator_alpha",
      "developer_alpha",
      "marketer_alpha",
      "readonly_alpha",
    ] as const) {
      await db.as(label, async (q) => {
        expect(await sqlState(q(...grant("outsider", ALPHA, "read_only"))), label).toBe(DENIED);
        expect((await q("delete from public.memberships")).rowCount, label).toBe(0);
        expect(
          (await q("update public.memberships set role = 'administrator'")).rowCount,
          label,
        ).toBe(0);
      });
    }
  });

  it("stops people changing their own access", async () => {
    await db.as("admin_portfolio", async (q) => {
      expect(
        await sqlState(
          q("update public.memberships set role = 'owner' where user_id = auth.uid()"),
        ),
      ).toBe(DENIED);
      expect(await sqlState(q("delete from public.memberships where user_id = auth.uid()"))).toBe(
        DENIED,
      );
    });
    await db.as("owner", async (q) => {
      expect(
        await sqlState(q("delete from public.memberships where user_id = auth.uid()")),
      ).not.toBeNull();
    });
  });

  it("stops an administrator removing or demoting a partner or owner", async () => {
    await db.as("admin_portfolio", async (q) => {
      for (const target of ["owner", "partner"]) {
        expect(
          await sqlState(q("delete from public.memberships where user_id = $1", [userId(target)])),
          target,
        ).toBe(DENIED);
        expect(
          await sqlState(
            q("update public.memberships set role = 'read_only' where user_id = $1", [
              userId(target),
            ]),
          ),
          target,
        ).toBe(DENIED);
      }
    });
  });

  it("enforces where each role may be assigned", async () => {
    await db.asService(async (q) => {
      expect(await sqlState(q(...grant("outsider", ALPHA, "owner")))).toBe("23514");
      expect(await sqlState(q(...grant("outsider", ALPHA, "business_partner")))).toBe("23514");
      expect(await sqlState(q(...grant("outsider", null, "business_operator")))).toBe("23514");
    });
  });

  it("always keeps at least one owner, even against trusted code", async () => {
    await db.asService(async (q) => {
      expect(
        await sqlState(q("delete from public.memberships where user_id = $1", [userId("owner")])),
      ).toBe("23514");
      expect(
        await sqlState(
          q("update public.memberships set role = 'business_partner' where user_id = $1", [
            userId("owner"),
          ]),
        ),
      ).toBe("23514");
      // With a second owner in place, the first can be removed.
      await q(...grant("outsider", null, "owner"));
      expect(
        await sqlState(q("delete from public.memberships where user_id = $1", [userId("owner")])),
      ).toBeNull();
    });
  });

  it("allows one role per person per scope", async () => {
    await db.asService(async (q) => {
      expect(await sqlState(q(...grant("operator_alpha", ALPHA, "read_only")))).toBe("23505");
      expect(await sqlState(q(...grant("owner", null, "administrator")))).toBe("23505");
    });
  });
});

describe("profiles and deactivation", () => {
  it("lets people edit their own contact details and nothing else", async () => {
    await db.as("operator_alpha", async (q) => {
      expect(
        (await q("update public.profiles set full_name = 'Sam Operator' where id = auth.uid()"))
          .rowCount,
      ).toBe(1);
      expect(
        await sqlState(
          q("update public.profiles set email = 'other@x.example' where id = auth.uid()"),
        ),
      ).toBe(DENIED);
      expect(
        await sqlState(q("update public.profiles set is_active = false where id = auth.uid()")),
      ).toBe(DENIED);
      expect(
        (await q("update public.profiles set full_name = 'Hijacked' where id <> auth.uid()"))
          .rowCount,
      ).toBe(0);
    });
  });

  it("shows people only the colleagues they are allowed to see", async () => {
    await db.as("operator_alpha", async (q) => {
      expect(await count(q, "select 1 from public.profiles")).toBe(1);
    });
    await db.as("admin_alpha", async (q) => {
      // Members of business A only.
      expect(await count(q, "select 1 from public.profiles")).toBe(5);
    });
    await db.as("owner", async (q) => {
      expect(await count(q, "select 1 from public.profiles")).toBe(13);
    });
  });

  it("removes all access the moment an account is deactivated", async () => {
    await db.as(
      "admin_portfolio",
      async (q) => {
        const result = await q("update public.profiles set is_active = false where id = $1", [
          userId("operator_alpha"),
        ]);
        expect(result.rowCount).toBe(1);
      },
      { commit: true },
    );
    await db.as("operator_alpha", async (q) => {
      expect(await count(q, "select 1 from public.leads")).toBe(0);
      expect(await count(q, "select 1 from public.businesses")).toBe(0);
    });
    await db.admin("update public.profiles set is_active = true where id = $1", [
      userId("operator_alpha"),
    ]);
  });

  it("stops an administrator deactivating someone of equal or higher rank", async () => {
    await db.as("admin_portfolio", async (q) => {
      for (const target of ["owner", "partner"]) {
        expect(
          await sqlState(
            q("update public.profiles set is_active = false where id = $1", [userId(target)]),
          ),
          target,
        ).toBe(DENIED);
      }
    });
    await db.as("admin_alpha", async (q) => {
      // A business-scoped administrator has no portfolio user.manage: the row is not updatable.
      const result = await q("update public.profiles set is_active = false where id = $1", [
        userId("operator_alpha"),
      ]);
      expect(result.rowCount).toBe(0);
    });
  });
});
