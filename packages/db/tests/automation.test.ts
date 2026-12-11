import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ALPHA, DENIED, TestDatabase, count, sqlState, userId, type Query } from "./support/db";

let db: TestDatabase;

beforeAll(async () => {
  db = await TestDatabase.create("automation");
});
afterAll(async () => {
  await db.destroy();
});

const NOT_READY = "55000";
const LIMIT = "54000";

const startRun = (
  q: Query,
  overrides: { attempt?: number; cost?: number; workflow?: string; agent?: string } = {},
) =>
  q(
    "insert into public.automation_runs (workflow_key, agent_key, attempt, cost_cents) values ($1, $2, $3, $4) returning id",
    [
      overrides.workflow ?? "daily-lead-monitor",
      overrides.agent ?? "lead-management",
      overrides.attempt ?? 1,
      overrides.cost ?? 0,
    ],
  );

describe("global pause switch", () => {
  it("can be used by people with automation.pause and nobody else", async () => {
    for (const label of [
      "operator_alpha",
      "marketer_portfolio",
      "readonly_portfolio",
      "outsider",
    ] as const) {
      await db.as(label, async (q) => {
        expect(await sqlState(q("select public.set_automation_paused(true, 'x')")), label).toBe(
          DENIED,
        );
      });
    }
    await db.asAnon(async (q) => {
      expect(await sqlState(q("select public.set_automation_paused(true, 'x')"))).toBe(DENIED);
    });
    await db.as("admin_portfolio", async (q) => {
      const status = (
        await q("select public.set_automation_paused(true, 'Investigating bad output') as s")
      ).rows[0].s;
      expect(status.paused).toBe(true);
      expect(status.pause.reason).toBe("Investigating bad output");
      expect(status.pause.by).toBe(userId("admin_portfolio"));
    });
  });

  it("does not extend to a developer scoped to one business", async () => {
    // automation.pause is a portfolio permission.
    await db.as("developer_alpha", async (q) => {
      expect(await sqlState(q("select public.set_automation_paused(true, 'x')"))).toBe(DENIED);
    });
  });

  it("stops new runs and the execution of approved actions while paused", async () => {
    await db.asService(async (q) => {
      expect(await sqlState(startRun(q))).toBeNull();
      await q("select public.set_automation_paused(true, 'Maintenance')");
      expect(await sqlState(startRun(q))).toBe(NOT_READY);
    });

    const id = await raiseRequest(ALPHA, "review_reply_publish");
    await db.as(
      "owner",
      (q) => q("update public.approval_requests set status = 'approved' where id = $1", [id]),
      {
        commit: true,
      },
    );
    await db.asService(async (q) => {
      await q("select public.set_automation_paused(true, 'Maintenance')");
      expect(
        await sqlState(
          q("update public.approval_requests set status = 'executed' where id = $1", [id]),
        ),
      ).toBe(NOT_READY);
      await q("select public.set_automation_paused(false, 'Done')");
      expect(
        await sqlState(
          q("update public.approval_requests set status = 'executed' where id = $1", [id]),
        ),
      ).toBeNull();
    });
  });

  it("lets an agent pause automation but never resume it", async () => {
    await db.asService(
      async (q) => {
        const paused = (
          await q("select public.set_automation_paused(true, 'Anomaly detected') as s")
        ).rows[0].s;
        expect(paused.pause.agent).toBe("security");
        expect(await sqlState(q("select public.set_automation_paused(false, 'All clear')"))).toBe(
          DENIED,
        );
      },
      { agentKey: "security" },
    );
  });

  it("treats a missing pause setting as paused", async () => {
    await db.asService(async (q) => {
      await q("delete from public.system_settings where key = 'automation.pause'");
      expect((await q("select public.automation_status() as s")).rows[0].s.paused).toBe(true);
      expect(await sqlState(startRun(q))).toBe(NOT_READY);
    });
  });

  it("records every use of the switch in the audit log", async () => {
    await db.as("owner", async (q) => {
      await q("select public.set_automation_paused(true, 'Audit check')");
      const rows = await q(
        "select actor_id, new_data from public.audit_log where entity_table = 'system_settings' and entity_id = 'automation.pause' and action = 'update'",
      );
      expect(rows.rows).toHaveLength(1);
      expect(rows.rows[0].actor_id).toBe(userId("owner"));
      expect(rows.rows[0].new_data.value.reason).toBe("Audit check");
    });
  });
});

describe("run limits", () => {
  it("refuses runs for workflows that are switched off or agents that are not enabled", async () => {
    await db.asService(async (q) => {
      expect(
        await sqlState(startRun(q, { workflow: "weekly-seo-audit", agent: "local-seo" })),
      ).toBe(NOT_READY);
      await q("update public.agents set status = 'paused' where key = 'lead-management'");
      expect(await sqlState(startRun(q))).toBe(NOT_READY);
    });
  });

  it("refuses a run under an agent the workflow does not belong to", async () => {
    await db.asService(async (q) => {
      expect(await sqlState(startRun(q, { agent: "finance" }))).toBe(DENIED);
    });
  });

  it("enforces the retry limit", async () => {
    await db.asService(async (q) => {
      // daily-lead-monitor allows 2 retries: attempts 1 to 3.
      expect(await sqlState(startRun(q, { attempt: 3 }))).toBeNull();
      expect(await sqlState(startRun(q, { attempt: 4 }))).toBe(LIMIT);
    });
  });

  it("enforces each agent's daily run allowance", async () => {
    await db.asService(async (q) => {
      await q("update public.agents set max_runs_per_day = 3 where key = 'lead-management'");
      // Two runs already exist from the fixtures.
      expect(await sqlState(startRun(q))).toBeNull();
      expect(await sqlState(startRun(q))).toBe(LIMIT);
    });
  });

  it("enforces the daily and monthly spending limits", async () => {
    await db.asService(async (q) => {
      const run = (await startRun(q)).rows[0].id as string;
      await q(
        "update public.automation_runs set status = 'succeeded', cost_cents = 1000 where id = $1",
        [run],
      );
      expect(await sqlState(startRun(q))).toBe(LIMIT);

      await q(
        "update public.system_settings set value = '100000'::jsonb where key = 'automation.daily_spend_limit_cents'",
      );
      await q(
        "update public.system_settings set value = '1000'::jsonb where key = 'automation.monthly_spend_limit_cents'",
      );
      expect(await sqlState(startRun(q))).toBe(LIMIT);

      await q(
        "update public.system_settings set value = '100000'::jsonb where key = 'automation.monthly_spend_limit_cents'",
      );
      expect(await sqlState(startRun(q))).toBeNull();
      const status = (await q("select public.automation_status() as s")).rows[0].s;
      expect(status.spent_today_cents).toBe(1000);
    });
  });

  it("keeps finished runs closed and their identity fixed", async () => {
    await db.asService(async (q) => {
      const run = (await startRun(q)).rows[0].id as string;
      const finished = await q(
        "update public.automation_runs set status = 'failed', error = 'timeout' where id = $1 returning finished_at",
        [run],
      );
      expect(finished.rows[0].finished_at).not.toBeNull();
      expect(
        await sqlState(
          q("update public.automation_runs set status = 'running' where id = $1", [run]),
        ),
      ).toBe(DENIED);
      expect(
        await sqlState(q("update public.automation_runs set attempt = 9 where id = $1", [run])),
      ).toBe(DENIED);
    });
  });

  it("gives people read-only access to runs and limits changes to those with automation.manage", async () => {
    await db.as("developer_alpha", async (q) => {
      // Runs for their own business only; no way to write.
      expect(await count(q, "select 1 from public.automation_runs")).toBe(1);
      expect(await sqlState(startRun(q))).toBe(DENIED);
      // Workflow definitions are portfolio-level.
      expect(await count(q, "select 1 from public.automation_workflows")).toBe(0);
    });
    await db.as("operator_alpha", async (q) => {
      // Operators do not hold automation.read.
      expect(await count(q, "select 1 from public.automation_runs")).toBe(0);
    });
    await db.as("marketer_portfolio", async (q) => {
      expect(await count(q, "select 1 from public.automation_workflows")).toBe(21);
      expect((await q("update public.automation_workflows set enabled = true")).rowCount).toBe(0);
      expect((await q("update public.agents set max_runs_per_day = 999")).rowCount).toBe(0);
    });
    await db.as("admin_portfolio", async (q) => {
      expect(
        (
          await q(
            "update public.automation_workflows set enabled = true where key = 'weekly-seo-audit'",
          )
        ).rowCount,
      ).toBe(1);
      expect(
        (await q("update public.agents set status = 'paused' where key = 'content'")).rowCount,
      ).toBe(1);
      // Workflows and agents are defined in code: no inserting or deleting through the API.
      expect(await sqlState(q("delete from public.agents where key = 'content'"))).toBe(DENIED);
    });
  });
});

/** Raises a fresh pending request, as the platform would on an agent's behalf. */
async function raiseRequest(
  business: string | null,
  actionType: string,
  agent = "gbp",
): Promise<string> {
  const [row] = await db.admin<{ id: string }>(
    `insert into public.approval_requests (business_id, action_type, title, summary, requested_by_agent)
     values ($1, $2, 'Test request', 'Raised by the test suite', $3) returning id`,
    [business, actionType, agent],
  );
  return row!.id;
}

describe("approval queue", () => {
  it("only lets the platform raise requests", async () => {
    await db.as("owner", async (q) => {
      expect(
        await sqlState(
          q(
            "insert into public.approval_requests (business_id, action_type, title, summary, requested_by_user) values ($1, 'purchase', 't', 's', auth.uid())",
            [ALPHA],
          ),
        ),
      ).toBe(DENIED);
    });
    await db.asService(async (q) => {
      expect(
        await sqlState(
          q(
            "insert into public.approval_requests (business_id, action_type, title, summary, requested_by_agent, status, decided_at) values ($1, 'purchase', 't', 's', 'devops', 'approved', now())",
            [ALPHA],
          ),
        ),
      ).toBe("23514");
    });
  });

  it("lets a person decide only actions they could perform themselves", async () => {
    const reviewReply = await raiseRequest(ALPHA, "review_reply_publish"); // needs gbp.publish
    const purchase = await raiseRequest(null, "purchase", "devops"); // needs finance.approve_spend

    await db.as("operator_alpha", async (q) => {
      // Sees the queue for their business but cannot publish to Google.
      expect(
        await count(q, "select 1 from public.approval_requests where id = $1", [reviewReply]),
      ).toBe(1);
      expect(
        await count(q, "select 1 from public.approval_requests where id = $1", [purchase]),
      ).toBe(0);
      expect(
        await sqlState(
          q("update public.approval_requests set status = 'approved' where id = $1", [reviewReply]),
        ),
      ).toBe(DENIED);
    });
    await db.as("marketer_alpha", async (q) => {
      const decided = await q(
        "update public.approval_requests set status = 'approved', decision_note = 'Reads well' where id = $1 returning decided_by, decided_at is not null as stamped",
        [reviewReply],
      );
      expect(decided.rows[0]).toEqual({ decided_by: userId("marketer_alpha"), stamped: true });
    });
    await db.as("admin_portfolio", async (q) => {
      // Administrators cannot approve spending.
      expect(
        await sqlState(
          q("update public.approval_requests set status = 'approved' where id = $1", [purchase]),
        ),
      ).toBe(DENIED);
    });
    await db.as("partner", async (q) => {
      expect(
        (
          await q(
            "update public.approval_requests set status = 'rejected', decision_note = 'Too expensive' where id = $1",
            [purchase],
          )
        ).rowCount,
      ).toBe(1);
    });
  });

  it("makes decisions final and requests unalterable", async () => {
    const request = await raiseRequest(ALPHA, "review_reply_publish");
    await db.as("owner", async (q) => {
      expect(
        await sqlState(
          q("update public.approval_requests set payload = '{\"x\":1}'::jsonb where id = $1", [
            request,
          ]),
        ),
      ).toBe(DENIED);
      await q("update public.approval_requests set status = 'rejected' where id = $1", [request]);
      expect(
        await sqlState(
          q("update public.approval_requests set status = 'approved' where id = $1", [request]),
        ),
      ).toBe(DENIED);
    });
    await db.asService(async (q) => {
      expect(
        await sqlState(
          q("update public.approval_requests set summary = 'Something else' where id = $1", [
            request,
          ]),
        ),
      ).toBe(DENIED);
    });
  });

  it("never lets trusted code or an agent approve, or execute what was not approved", async () => {
    const request = await raiseRequest(ALPHA, "review_reply_publish");
    for (const agentKey of [undefined, "gbp"]) {
      await db.asService(
        async (q) => {
          expect(
            await sqlState(
              q("update public.approval_requests set status = 'approved' where id = $1", [request]),
            ),
          ).toBe(DENIED);
          expect(
            await sqlState(
              q("update public.approval_requests set status = 'executed' where id = $1", [request]),
            ),
          ).toBe("23514");
          expect(
            await sqlState(
              q(
                "update public.approval_requests set decided_by = $2, decided_at = now(), status = 'approved' where id = $1",
                [request, userId("owner")],
              ),
            ),
          ).toBe(DENIED);
        },
        { agentKey },
      );
    }
  });

  it("refuses decisions on expired requests", async () => {
    const request = await raiseRequest(ALPHA, "review_reply_publish");
    await db.admin(
      "update public.approval_requests set expires_at = now() - interval '1 minute' where id = $1",
      [request],
    );
    await db.as("owner", async (q) => {
      expect(
        await sqlState(
          q("update public.approval_requests set status = 'approved' where id = $1", [request]),
        ),
      ).toBe(DENIED);
    });
    await db.asService(async (q) => {
      expect(
        await sqlState(
          q("update public.approval_requests set status = 'expired' where id = $1", [request]),
        ),
      ).toBeNull();
    });
  });
});
