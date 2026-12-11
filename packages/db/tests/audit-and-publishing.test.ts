import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ALPHA, BRAVO, DENIED, TestDatabase, count, sqlState, userId } from "./support/db";

let db: TestDatabase;

beforeAll(async () => {
  db = await TestDatabase.create("audit_publishing");
});
afterAll(async () => {
  await db.destroy();
});

describe("audit log", () => {
  it("records who changed what, storing only the columns that changed", async () => {
    await db.as(
      "operator_alpha",
      async (q) => {
        await q("update public.customers set notes = 'Prefers mornings' where business_id = $1", [
          ALPHA,
        ]);
      },
      { commit: true },
    );

    const rows = await db.admin<Record<string, unknown>>(
      `select actor_type, actor_id, business_id, action, old_data, new_data
         from public.audit_log where entity_table = 'customers' and action = 'update'`,
    );
    expect(rows).toEqual([
      {
        actor_type: "user",
        actor_id: userId("operator_alpha"),
        business_id: ALPHA,
        action: "update",
        old_data: { notes: null },
        new_data: { notes: "Prefers mornings" },
      },
    ]);
  });

  it("attributes changes made by an automation worker to its agent", async () => {
    await db.asService(
      async (q) => {
        await q("update public.tasks set status = 'in_progress' where business_id = $1", [ALPHA]);
        const rows = await q(
          "select actor_type, agent_key from public.audit_log where entity_table = 'tasks' and action = 'update'",
        );
        expect(rows.rows).toEqual([{ actor_type: "agent", agent_key: "orchestrator" }]);
      },
      { agentKey: "orchestrator" },
    );
  });

  it("records inserts and deletes in full and skips updates that change nothing", async () => {
    await db.as("operator_alpha", async (q) => {
      const before = await count(q, "select 1 from public.tasks");
      await q("update public.tasks set title = title where business_id = $1", [ALPHA]);
      const created = await q(
        "insert into public.tasks (business_id, title) values ($1, 'Order a bin') returning id",
        [ALPHA],
      );
      await q("delete from public.tasks where id = $1", [created.rows[0].id]);
      expect(await count(q, "select 1 from public.tasks")).toBe(before);
    });
    // Rolled back with the transaction, so check within a committed service session instead.
    await db.asService(async (q) => {
      const created = await q(
        "insert into public.tasks (business_id, title) values ($1, 'Order a bin') returning id",
        [ALPHA],
      );
      const id = created.rows[0].id as string;
      await q("update public.tasks set title = title where id = $1", [id]);
      await q("delete from public.tasks where id = $1", [id]);
      const rows = await q(
        "select action, old_data ->> 'title' as old_title, new_data ->> 'title' as new_title from public.audit_log where entity_table = 'tasks' and entity_id = $1 order by id",
        [id],
      );
      expect(rows.rows).toEqual([
        { action: "insert", old_title: null, new_title: "Order a bin" },
        { action: "delete", old_title: "Order a bin", new_title: null },
      ]);
    });
  });

  it("cannot be edited, deleted or emptied by anyone, including trusted code", async () => {
    await db.as("owner", async (q) => {
      expect(await sqlState(q("update public.audit_log set action = 'x'"))).toBe(DENIED);
      expect(await sqlState(q("delete from public.audit_log"))).toBe(DENIED);
      expect(
        await sqlState(
          q(
            "insert into public.audit_log (actor_type, action, entity_table) values ('user', 'x', 'y')",
          ),
        ),
      ).toBe(DENIED);
    });
    await db.asService(async (q) => {
      expect(await sqlState(q("update public.audit_log set action = 'x'"))).toBe(DENIED);
      expect(await sqlState(q("delete from public.audit_log"))).toBe(DENIED);
      expect(await sqlState(q("truncate public.audit_log"))).toBe(DENIED);
    });
    // Even the database owner is stopped by the trigger.
    expect(await sqlState(db.admin("delete from public.audit_log"))).toBe(DENIED);
    expect(await sqlState(db.admin("truncate public.audit_log"))).toBe(DENIED);
  });

  it("is visible only to people with audit.read, and only for their businesses", async () => {
    await db.as("admin_alpha", async (q) => {
      expect(
        await count(q, "select 1 from public.audit_log where business_id = $1", [ALPHA]),
      ).toBeGreaterThan(0);
      expect(await count(q, "select 1 from public.audit_log where business_id = $1", [BRAVO])).toBe(
        0,
      );
      expect(await count(q, "select 1 from public.audit_log where business_id is null")).toBe(0);
    });
    for (const label of [
      "operator_alpha",
      "developer_alpha",
      "marketer_alpha",
      "readonly_alpha",
    ] as const) {
      await db.as(label, async (q) => {
        expect(await count(q, "select 1 from public.audit_log"), label).toBe(0);
      });
    }
    await db.as("owner", async (q) => {
      expect(
        await count(q, "select 1 from public.audit_log where business_id is null"),
      ).toBeGreaterThan(0);
    });
  });

  it("survives the deletion of the person it describes", async () => {
    // Account deletion is done by the auth service, outside the API roles.
    await db.admin("delete from auth.users where id = $1", [userId("readonly_alpha")]);
    const rows = await db.admin(
      "select action from public.audit_log where entity_table = 'memberships' and old_data ->> 'user_id' = $1",
      [userId("readonly_alpha")],
    );
    expect(rows).toEqual([{ action: "delete" }]);
  });
});

describe("publishing website content", () => {
  const draft =
    "update public.site_pages set title = 'Reworded' where business_id = $1 and status = 'draft'";
  const live =
    "update public.site_pages set title = 'Reworded' where business_id = $1 and status = 'published'";
  const publish =
    "update public.site_pages set status = 'published' where business_id = $1 and path = '/draft-page' returning published_by";

  it("lets a developer edit drafts but not publish or alter live pages", async () => {
    await db.as("developer_alpha", async (q) => {
      expect((await q(draft, [ALPHA])).rowCount).toBe(1);
      expect(await sqlState(q(live, [ALPHA]))).toBe(DENIED);
      expect(await sqlState(q(publish, [ALPHA]))).toBe(DENIED);
      expect(
        await sqlState(
          q("delete from public.site_pages where business_id = $1 and status = 'published'", [
            ALPHA,
          ]),
        ),
      ).toBe(DENIED);
      expect(
        await sqlState(
          q("update public.sites set theme = '{}'::jsonb where business_id = $1", [ALPHA]),
        ),
      ).toBe(DENIED);
      expect(
        await sqlState(
          q(
            "insert into public.site_pages (business_id, site_id, path, page_type, title, status) select business_id, id, '/sneaky', 'custom', 'Sneaky', 'published' from public.sites where business_id = $1",
            [ALPHA],
          ),
        ),
      ).toBe(DENIED);
    });
  });

  it("lets a marketing manager publish, and records who did", async () => {
    await db.as("marketer_alpha", async (q) => {
      const result = await q(publish, [ALPHA]);
      expect(result.rows[0].published_by).toBe(userId("marketer_alpha"));
      expect((await q(live, [ALPHA])).rowCount).toBe(2);
    });
  });

  it("does not let published_by be forged", async () => {
    await db.as("marketer_alpha", async (q) => {
      const result = await q(
        "update public.site_pages set status = 'published', published_by = $2 where business_id = $1 and path = '/draft-page' returning published_by",
        [ALPHA, userId("owner")],
      );
      expect(result.rows[0].published_by).toBe(userId("marketer_alpha"));
    });
  });
});

describe("publishing to Google and approving content", () => {
  it("lets an administrator draft a Google post but needs gbp.publish to approve it", async () => {
    // A role with gbp.manage but without gbp.publish does not exist by default,
    // so remove the permission from administrators for this check.
    await db.admin(
      "delete from public.role_permissions where role = 'administrator' and permission = 'gbp.publish'",
    );
    await db.as("admin_alpha", async (q) => {
      expect(
        (
          await q("update public.gbp_posts set summary = 'Reworded post' where business_id = $1", [
            ALPHA,
          ])
        ).rowCount,
      ).toBe(1);
      expect(
        await sqlState(
          q("update public.gbp_posts set status = 'approved' where business_id = $1", [ALPHA]),
        ),
      ).toBe(DENIED);
      expect(
        await sqlState(
          q(
            "update public.gbp_review_reply_drafts set status = 'published' where business_id = $1",
            [ALPHA],
          ),
        ),
      ).toBe(DENIED);
    });
    await db.as("marketer_alpha", async (q) => {
      expect(
        (await q("update public.gbp_posts set status = 'approved' where business_id = $1", [ALPHA]))
          .rowCount,
      ).toBe(1);
    });
    await db.admin(
      "insert into public.role_permissions (role, permission) values ('administrator', 'gbp.publish')",
    );
  });

  it("stamps content approval and does not let it be forged", async () => {
    await db.admin(
      "delete from public.role_permissions where role = 'administrator' and permission = 'content.publish'",
    );
    await db.as("admin_alpha", async (q) => {
      expect(
        await sqlState(
          q("update public.content_items set status = 'approved' where business_id = $1", [ALPHA]),
        ),
      ).toBe(DENIED);
      const forged = await q(
        "update public.content_items set approved_by = auth.uid(), approved_at = now() where business_id = $1 returning approved_by",
        [ALPHA],
      );
      expect(forged.rows[0].approved_by).toBeNull();
    });
    await db.as("marketer_alpha", async (q) => {
      const approved = await q(
        "update public.content_items set status = 'approved' where business_id = $1 returning approved_by",
        [ALPHA],
      );
      expect(approved.rows[0].approved_by).toBe(userId("marketer_alpha"));
    });
    await db.admin(
      "insert into public.role_permissions (role, permission) values ('administrator', 'content.publish')",
    );
  });

  it("needs spending approval to start a campaign or change a live budget", async () => {
    const activate =
      "update public.marketing_campaigns set status = 'active' where business_id = $1 returning approved_by";
    await db.as("marketer_alpha", async (q) => {
      expect(
        (
          await q("update public.marketing_campaigns set budget = 500 where business_id = $1", [
            ALPHA,
          ])
        ).rowCount,
      ).toBe(1);
      expect(await sqlState(q(activate, [ALPHA]))).toBe(DENIED);
    });
    await db.as("admin_alpha", async (q) => {
      expect(await sqlState(q(activate, [ALPHA]))).toBe(DENIED);
    });
    await db.as(
      "partner",
      async (q) => {
        expect((await q(activate, [ALPHA])).rows[0].approved_by).toBe(userId("partner"));
      },
      { commit: true },
    );
    await db.as("marketer_alpha", async (q) => {
      expect(
        await sqlState(
          q("update public.marketing_campaigns set budget = 5000 where business_id = $1", [ALPHA]),
        ),
      ).toBe(DENIED);
    });
  });
});
