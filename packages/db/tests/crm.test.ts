import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ALPHA, BRAVO, DENIED, TestDatabase, sqlState, userId } from "./support/db";

let db: TestDatabase;

beforeAll(async () => {
  db = await TestDatabase.create("crm");
});
afterAll(async () => {
  await db.destroy();
});

const leadOf = async (business: string): Promise<string> => {
  const [row] = await db.admin<{ id: string }>(
    "select id from public.leads where business_id = $1 order by created_at limit 1",
    [business],
  );
  return row!.id;
};

describe("lead pipeline", () => {
  it("records every stage change with who made it", async () => {
    const lead = await leadOf(ALPHA);
    await db.as("operator_alpha", async (q) => {
      await q("update public.leads set stage = 'contacted' where id = $1", [lead]);
      await q("update public.leads set stage = 'estimate_sent' where id = $1", [lead]);
      const history = await q(
        "select from_stage::text, to_stage::text, changed_by from public.lead_stage_history where lead_id = $1 order by id",
        [lead],
      );
      expect(history.rows).toEqual([
        { from_stage: null, to_stage: "new", changed_by: null },
        { from_stage: "new", to_stage: "contacted", changed_by: userId("operator_alpha") },
        {
          from_stage: "contacted",
          to_stage: "estimate_sent",
          changed_by: userId("operator_alpha"),
        },
      ]);
      const state = await q(
        "select first_contacted_at is not null as contacted, won_at from public.leads where id = $1",
        [lead],
      );
      expect(state.rows[0]).toEqual({ contacted: true, won_at: null });
    });
  });

  it("rejects moves the pipeline does not allow", async () => {
    const lead = await leadOf(ALPHA);
    await db.as("operator_alpha", async (q) => {
      expect(
        await sqlState(q("update public.leads set stage = 'scheduled' where id = $1", [lead])),
      ).toBe("23514");
      await q("update public.leads set stage = 'site_visit' where id = $1", [lead]);
      expect(
        await sqlState(q("update public.leads set stage = 'contacted' where id = $1", [lead])),
      ).toBe("23514");
    });
  });

  it("needs a reason to mark a lead lost, and clears it when the lead is reopened", async () => {
    const lead = await leadOf(ALPHA);
    await db.as("operator_alpha", async (q) => {
      expect(
        await sqlState(q("update public.leads set stage = 'lost' where id = $1", [lead])),
      ).toBe("23514");
      await q(
        "update public.leads set stage = 'lost', lost_reason = 'Chose another quote' where id = $1",
        [lead],
      );
      const reopened = await q(
        "update public.leads set stage = 'contacted' where id = $1 returning lost_reason, lost_at",
        [lead],
      );
      expect(reopened.rows[0]).toEqual({ lost_reason: null, lost_at: null });
    });
  });

  it("stamps wins and completions", async () => {
    const lead = await leadOf(ALPHA);
    await db.as("operator_alpha", async (q) => {
      await q("update public.leads set stage = 'won' where id = $1", [lead]);
      await q("update public.leads set stage = 'scheduled' where id = $1", [lead]);
      const done = await q(
        "update public.leads set stage = 'completed' where id = $1 returning won_at is not null as won, completed_at is not null as completed",
        [lead],
      );
      expect(done.rows[0]).toEqual({ won: true, completed: true });
      // Completed is final.
      expect(
        await sqlState(
          q("update public.leads set stage = 'lost', lost_reason = 'x' where id = $1", [lead]),
        ),
      ).toBe("23514");
    });
  });

  it("keeps stage history and references tamper-proof", async () => {
    const lead = await leadOf(ALPHA);
    await db.as("admin_alpha", async (q) => {
      expect(
        await sqlState(q("delete from public.lead_stage_history where lead_id = $1", [lead])),
      ).toBe(DENIED);
      expect(
        await sqlState(
          q("update public.lead_stage_history set to_stage = 'won' where lead_id = $1", [lead]),
        ),
      ).toBe(DENIED);
      expect(
        await sqlState(q("update public.leads set reference = 'Q-FORGED' where id = $1", [lead])),
      ).toBe(DENIED);
    });
  });

  it("generates a reference for leads entered by staff", async () => {
    await db.as("operator_alpha", async (q) => {
      const created = await q(
        "insert into public.leads (business_id, contact_name, source) values ($1, 'Phone enquiry', 'phone') returning reference, stage::text",
        [ALPHA],
      );
      expect(created.rows[0].reference).toMatch(/^Q-[0-9A-F]{10}$/);
      expect(created.rows[0].stage).toBe("new");
    });
  });
});

describe("customer consent", () => {
  it("cannot record marketing consent without recording when it was given", async () => {
    await db.as("operator_alpha", async (q) => {
      expect(
        await sqlState(
          q("update public.customers set marketing_consent = true where business_id = $1", [ALPHA]),
        ),
      ).toBe("23514");
      expect(
        (
          await q(
            "update public.customers set marketing_consent = true, marketing_consent_at = now(), marketing_consent_source = 'phone' where business_id = $1",
            [ALPHA],
          )
        ).rowCount,
      ).toBe(1);
    });
  });
});

describe("lead transfers between businesses", () => {
  const transferOf = async (business: string): Promise<string> => {
    const [row] = await db.admin<{ id: string }>(
      "select id from public.lead_transfers where business_id = $1",
      [business],
    );
    return row!.id;
  };

  it("cannot be approved without recorded customer consent", async () => {
    const transfer = await transferOf(ALPHA);
    await db.as("owner", async (q) => {
      expect(
        await sqlState(
          q("update public.lead_transfers set status = 'approved' where id = $1", [transfer]),
        ),
      ).toBe("23514");
      const approved = await q(
        `update public.lead_transfers
            set status = 'approved', customer_consent = true, consent_method = 'phone call',
                consent_recorded_at = now()
          where id = $1 returning decided_by`,
        [transfer],
      );
      expect(approved.rows[0].decided_by).toBe(userId("owner"));
    });
  });

  it("cannot be approved by someone who only has access to one of the two businesses", async () => {
    const transfer = await transferOf(ALPHA);
    const consent =
      "status = 'approved', customer_consent = true, consent_method = 'email', consent_recorded_at = now()";
    await db.as("admin_alpha", async (q) => {
      // Holds lead.transfer for A, but has no standing in B.
      expect(
        await sqlState(q(`update public.lead_transfers set ${consent} where id = $1`, [transfer])),
      ).toBe(DENIED);
    });
    await db.as("operator_alpha", async (q) => {
      // Operators cannot authorise transfers at all.
      expect(
        (await q(`update public.lead_transfers set ${consent} where id = $1`, [transfer])).rowCount,
      ).toBe(0);
    });
    await db.as("admin_portfolio", async (q) => {
      expect(
        (await q(`update public.lead_transfers set ${consent} where id = $1`, [transfer])).rowCount,
      ).toBe(1);
    });
  });

  it("cannot be completed, re-targeted or re-decided by a user", async () => {
    const transfer = await transferOf(BRAVO);
    await db.as("owner", async (q) => {
      expect(
        await sqlState(
          q("update public.lead_transfers set status = 'completed' where id = $1", [transfer]),
        ),
      ).toBe(DENIED);
      expect(
        await sqlState(
          q("update public.lead_transfers set to_business_id = business_id where id = $1", [
            transfer,
          ]),
        ),
      ).not.toBeNull();
      await q("update public.lead_transfers set status = 'rejected' where id = $1", [transfer]);
      expect(
        await sqlState(
          q("update public.lead_transfers set status = 'requested' where id = $1", [transfer]),
        ),
      ).toBe(DENIED);
    });
  });

  it("leaves the lead with its original business until the platform completes the transfer", async () => {
    const lead = await leadOf(ALPHA);
    await db.as("operator_bravo", async (q) => {
      expect((await q("select 1 from public.leads where id = $1", [lead])).rowCount).toBe(0);
      expect(
        (await q("select 1 from public.lead_transfers where to_business_id = $1", [BRAVO]))
          .rowCount,
      ).toBe(0);
    });
  });
});

describe("estimates", () => {
  it("computes line amounts and keeps numbers unique per business", async () => {
    await db.as("operator_alpha", async (q) => {
      const item = await q(
        "select amount::text from public.estimate_line_items where business_id = $1",
        [ALPHA],
      );
      expect(item.rows[0].amount).toBe("1000.00");
      expect(
        await sqlState(
          q("insert into public.estimates (business_id, estimate_number) values ($1, 'E-0001')", [
            ALPHA,
          ]),
        ),
      ).toBe("23505");
    });
    // The same number is free to use in another business.
    await db.as("operator_bravo", async (q) => {
      expect(
        await sqlState(
          q("insert into public.estimates (business_id, estimate_number) values ($1, 'E-0002')", [
            BRAVO,
          ]),
        ),
      ).toBeNull();
    });
  });
});
