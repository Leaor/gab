import { AGENT_KEYS } from "@dbn/core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ALPHA, DENIED, TestDatabase, sqlState, userId } from "./support/db";

let db: TestDatabase;

beforeAll(async () => {
  db = await TestDatabase.create("agent_limits");
});
afterAll(async () => {
  await db.destroy();
});

// Automation workers connect with the service role, which bypasses row-level
// security, and identify the agent they act for with `set local app.agent_key`.
// These are the actions that must stay with a person no matter what key the
// worker holds.
const HUMAN_ONLY: Record<string, { sql: string; params: readonly unknown[] }> = {
  "publish a website page": {
    sql: "update public.site_pages set status = 'published' where business_id = $1 and path = '/draft-page'",
    params: [ALPHA],
  },
  "take a live page down": {
    sql: "delete from public.site_pages where business_id = $1 and status = 'published'",
    params: [ALPHA],
  },
  "approve a Google post": {
    sql: "update public.gbp_posts set status = 'approved' where business_id = $1",
    params: [ALPHA],
  },
  "publish a review reply": {
    sql: "update public.gbp_review_reply_drafts set status = 'published' where business_id = $1",
    params: [ALPHA],
  },
  "approve content": {
    sql: "update public.content_items set status = 'approved' where business_id = $1",
    params: [ALPHA],
  },
  "start a paid campaign": {
    sql: "update public.marketing_campaigns set status = 'active' where business_id = $1",
    params: [ALPHA],
  },
  "pause or relaunch a business": {
    sql: "update public.businesses set status = 'paused' where id = $1",
    params: [ALPHA],
  },
  "confirm an operating location": {
    sql: "update public.businesses set location_attested_at = now() + interval '1 second' where id = $1",
    params: [ALPHA],
  },
  "grant access": {
    sql: "insert into public.memberships (user_id, business_id, role) values ($2, $1, 'read_only')",
    params: [ALPHA, userId("outsider")],
  },
  "remove access": {
    sql: "delete from public.memberships where business_id = $1",
    params: [ALPHA],
  },
};

describe("a worker acting for an agent", () => {
  it("can prepare drafts", async () => {
    await db.asService(
      async (q) => {
        expect(
          (
            await q(
              "update public.site_pages set title = 'Reworded' where business_id = $1 and status = 'draft'",
              [ALPHA],
            )
          ).rowCount,
        ).toBe(1);
        expect(
          (
            await q("update public.gbp_posts set summary = 'Reworded' where business_id = $1", [
              ALPHA,
            ])
          ).rowCount,
        ).toBe(1);
        expect(
          (
            await q("update public.content_items set title = 'Reworded' where business_id = $1", [
              ALPHA,
            ])
          ).rowCount,
        ).toBe(1);
      },
      { agentKey: "content" },
    );
  });

  it.each(Object.keys(HUMAN_ONLY))("cannot %s, even with the service role", async (action) => {
    const { sql, params } = HUMAN_ONLY[action]!;
    for (const agentKey of AGENT_KEYS) {
      await db.asService(
        async (q) => {
          expect(await sqlState(q(sql, params)), `${agentKey}: ${action}`).toBe(DENIED);
        },
        { agentKey },
      );
    }
  });

  it("cannot approve or reject an approval request", async () => {
    await db.asService(
      async (q) => {
        const request = await q(
          `insert into public.approval_requests (business_id, action_type, title, summary, payload, requested_by_agent)
           values ($1, 'content_publish', 'Publish article', 'Agent asks to publish', '{}'::jsonb, 'content')
           returning id`,
          [ALPHA],
        );
        const id = request.rows[0].id;
        for (const status of ["approved", "rejected"]) {
          expect(
            await sqlState(
              q("update public.approval_requests set status = $2 where id = $1", [id, status]),
            ),
          ).toBe(DENIED);
        }
      },
      { agentKey: "content" },
    );
  });
});

describe("trusted code with no agent identity", () => {
  // The step that carries out an action after a person has approved it.
  it.each(["publish a website page", "approve content", "start a paid campaign"])(
    "can %s",
    async (action) => {
      const { sql, params } = HUMAN_ONLY[action]!;
      await db.asService(async (q) => {
        expect((await q(sql, params)).rowCount).toBeGreaterThan(0);
      });
    },
  );
});
