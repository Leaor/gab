import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ALPHA, DENIED, TestDatabase, sqlState, userId } from "./support/db";

let db: TestDatabase;

beforeAll(async () => {
  db = await TestDatabase.create("business");
});
afterAll(async () => {
  await db.destroy();
});

const newBusiness = (slug: string, status = "draft") =>
  [
    "insert into public.businesses (slug, name, status) values ($1, $2, $3) returning id, created_by, status",
    [slug, `${slug} demolition`, status],
  ] as const;

describe("business lifecycle", () => {
  it("lets portfolio administrators start a business, always as a draft", async () => {
    await db.as("admin_portfolio", async (q) => {
      const created = await q(...newBusiness("charlie"));
      expect(created.rows[0].created_by).toBe(userId("admin_portfolio"));
      expect(await sqlState(q(...newBusiness("delta", "active")))).toBe(DENIED);
    });
    for (const label of [
      "admin_alpha",
      "operator_alpha",
      "developer_alpha",
      "marketer_portfolio",
    ] as const) {
      await db.as(label, async (q) => {
        expect(await sqlState(q(...newBusiness("echo"))), label).toBe(DENIED);
      });
    }
  });

  it("needs a partner to launch a business, and a confirmed location", async () => {
    const { id } = await db.adminOne<{ id: string }>(
      `insert into public.businesses (slug, name, status, phone, address_line1, city, province, postal_code, location_type)
       values ('foxtrot', 'Foxtrot Demolition', 'pending_approval', '+14165550199', '1 Test Way', 'Toronto', 'ON', 'M5V 2T6', 'service_area')
       returning id`,
    );

    await db.as("admin_portfolio", async (q) => {
      // An administrator can prepare the business but not launch it or attest the location.
      expect(
        (await q("update public.businesses set status = 'onboarding' where id = $1", [id]))
          .rowCount,
      ).toBe(1);
      expect(
        await sqlState(q("update public.businesses set status = 'active' where id = $1", [id])),
      ).toBe(DENIED);
      expect(
        await sqlState(
          q("update public.businesses set location_attested_at = now() where id = $1", [id]),
        ),
      ).toBe(DENIED);
    });

    await db.as("partner", async (q) => {
      // Launching without the attestation violates the live-business requirements.
      expect(
        await sqlState(q("update public.businesses set status = 'active' where id = $1", [id])),
      ).toBe("23514");

      await q("update public.businesses set location_attested_at = now() where id = $1", [id]);
      const launched = await q(
        "update public.businesses set status = 'active' where id = $1 returning approved_by, launched_at, location_attested_by",
        [id],
      );
      expect(launched.rows[0].approved_by).toBe(userId("partner"));
      expect(launched.rows[0].location_attested_by).toBe(userId("partner"));
      expect(launched.rows[0].launched_at).not.toBeNull();
    });
  });

  it("clears the location attestation when the address changes", async () => {
    await db.asService(async (q) => {
      const created = await q(
        `insert into public.businesses (slug, name, status, phone, address_line1, city, province, location_type, location_attested_at)
         values ('golf', 'Golf Demolition', 'onboarding', '+14165550198', '5 Old Road', 'Toronto', 'ON', 'storefront', now())
         returning id`,
      );
      const id = created.rows[0].id as string;
      const moved = await q(
        "update public.businesses set address_line1 = '9 New Road' where id = $1 returning location_attested_at",
        [id],
      );
      expect(moved.rows[0].location_attested_at).toBeNull();
    });
  });

  it("refuses to change the address of a live business without a fresh attestation", async () => {
    await db.as("admin_alpha", async (q) => {
      // The address change clears the attestation, which a live business must have.
      expect(
        await sqlState(
          q("update public.businesses set address_line1 = '1 Elsewhere' where id = $1", [ALPHA]),
        ),
      ).toBe("23514");
      // Other details stay editable.
      expect(
        (await q("update public.businesses set description = 'Updated' where id = $1", [ALPHA]))
          .rowCount,
      ).toBe(1);
    });
    await db.as("owner", async (q) => {
      const result = await q(
        "update public.businesses set address_line1 = '1 Elsewhere', location_attested_at = now() where id = $1 returning location_attested_by",
        [ALPHA],
      );
      expect(result.rows[0].location_attested_by).toBe(userId("owner"));
    });
  });

  it("does not let approval fields be forged or a live business be paused without a partner", async () => {
    await db.as("admin_alpha", async (q) => {
      const result = await q(
        "update public.businesses set approved_by = $2, approved_at = now() where id = $1 returning approved_by",
        [ALPHA, userId("admin_alpha")],
      );
      expect(result.rows[0].approved_by).toBeNull();
      expect(
        await sqlState(q("update public.businesses set status = 'paused' where id = $1", [ALPHA])),
      ).toBe(DENIED);
      expect(
        await sqlState(
          q("update public.businesses set status = 'archived' where id = $1", [ALPHA]),
        ),
      ).toBe(DENIED);
    });
    await db.as("partner", async (q) => {
      expect(
        (await q("update public.businesses set status = 'paused' where id = $1", [ALPHA])).rowCount,
      ).toBe(1);
    });
  });

  it("never lets a business be deleted through the API", async () => {
    await db.as("owner", async (q) => {
      expect(await sqlState(q("delete from public.businesses where id = $1", [ALPHA]))).toBe(
        DENIED,
      );
    });
  });
});
