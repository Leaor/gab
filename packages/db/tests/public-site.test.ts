import { publicPageSchema, publicSiteSchema } from "@dbn/core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ALPHA, BRAVO, DENIED, INTAKE_TOKEN, TestDatabase, sqlState } from "./support/db";

/**
 * The public websites hold only the anonymous key. These tests act as that
 * anonymous caller and check it can read what a live site shows, submit a
 * quote request to the right business, and do nothing else.
 */

let db: TestDatabase;

beforeAll(async () => {
  db = await TestDatabase.create("public_site");
});
afterAll(async () => {
  await db.destroy();
});

const HOST_A = "alpha-demolition.example";
const HOST_B = "bravo-demolition.example";

const request = (overrides: Record<string, unknown> = {}) => ({
  name: "Jordan Lee",
  phone: "+14165550123",
  email: "Jordan@Example.com",
  description: "Detached garage, roughly 20 by 20 feet, needs to come down.",
  consentToContact: true,
  ...overrides,
});

const submit = (host: string, token: string | null, payload: unknown, client = "client-1") =>
  [
    "select public.submit_quote_request($1, $2, $3::jsonb, $4) as result",
    [host, token, JSON.stringify(payload), client],
  ] as const;

describe("public site data", () => {
  it("returns the live site's public details by hostname", async () => {
    await db.asAnon(async (q) => {
      const site = (await q("select public.get_public_site($1) as site", [HOST_A])).rows[0].site;
      expect(site.business.name).toBe("Alpha Demolition");
      expect(site.primary_hostname).toBe(HOST_A);
      expect(site.services.map((s: { key: string }) => s.key)).toEqual(["interior_demolition"]);
      expect(site.service_areas[0]).toMatchObject({ name: "Etobicoke", primary: true });
      expect(site.business.insured).toBe(true);
      // Only published pages are listed.
      expect(site.pages.map((p: { path: string }) => p.path)).toEqual(["/"]);
      // Nothing internal leaks.
      const text = JSON.stringify(site);
      for (const secret of [
        "legal_name",
        "business_number",
        "policy_number",
        "created_by",
        "GL-alpha",
      ]) {
        expect(text).not.toContain(secret);
      }
    });
  });

  it("returns data that satisfies the contract the website engine is built against", async () => {
    await db.asAnon(async (q) => {
      for (const host of [HOST_A, HOST_B]) {
        const site = (await q("select public.get_public_site($1) as site", [host])).rows[0].site;
        expect(publicSiteSchema.safeParse(site).error?.issues ?? []).toEqual([]);
        const page = (await q("select public.get_public_page($1, '/') as page", [host])).rows[0]
          .page;
        expect(publicPageSchema.safeParse(page).error?.issues ?? []).toEqual([]);
      }
    });
  });

  it("hides the street address of a service-area business and shows a storefront's", async () => {
    await db.asAnon(async (q) => {
      const a = (await q("select public.get_public_site($1) as site", [HOST_A])).rows[0].site;
      expect(a.business.location_type).toBe("service_area");
      expect(a.business.address).toEqual({ city: "Etobicoke", province: "ON", country: "CA" });

      const b = (await q("select public.get_public_site($1) as site", [HOST_B])).rows[0].site;
      expect(b.business.address.line1).toBe("200 Sample Street");
    });
  });

  it("returns published pages and never drafts", async () => {
    await db.asAnon(async (q) => {
      const home = (await q("select public.get_public_page($1, '/') as page", [HOST_A])).rows[0]
        .page;
      expect(home.title).toBe("Home of alpha");
      const draft = (await q("select public.get_public_page($1, '/draft-page') as page", [HOST_A]))
        .rows[0];
      expect(draft?.page ?? null).toBeNull();
    });
  });

  it("returns nothing for unknown hosts, unpublished sites and businesses that are not live", async () => {
    await db.asAnon(async (q) => {
      const unknown = (await q("select public.get_public_site('nobody.example') as site")).rows[0];
      expect(unknown?.site ?? null).toBeNull();
    });

    await db.admin("update public.sites set status = 'paused' where business_id = $1", [ALPHA]);
    await db.asAnon(async (q) => {
      expect(
        (await q("select public.get_public_site($1) as site", [HOST_A])).rows[0]?.site ?? null,
      ).toBeNull();
      expect(
        (await q("select public.get_public_page($1, '/') as page", [HOST_A])).rows[0]?.page ?? null,
      ).toBeNull();
    });
    await db.admin("update public.sites set status = 'published' where business_id = $1", [ALPHA]);

    await db.admin("update public.businesses set status = 'paused' where id = $1", [BRAVO]);
    await db.asAnon(async (q) => {
      expect(
        (await q("select public.get_public_site($1) as site", [HOST_B])).rows[0]?.site ?? null,
      ).toBeNull();
    });
    await db.admin("update public.businesses set status = 'active' where id = $1", [BRAVO]);
  });

  it("stops claiming insurance cover once the policy has expired", async () => {
    await db.admin(
      "update public.business_insurance set expiry_date = current_date - 1 where business_id = $1",
      [ALPHA],
    );
    await db.asAnon(async (q) => {
      const site = (await q("select public.get_public_site($1) as site", [HOST_A])).rows[0].site;
      expect(site.business.insured).toBe(false);
    });
    await db.admin(
      "update public.business_insurance set expiry_date = current_date + 200 where business_id = $1",
      [ALPHA],
    );
  });
});

describe("quote request intake", () => {
  it("creates the customer and lead in the business that owns the hostname", async () => {
    const reference = await db.asAnon(
      async (q) => {
        const result = (
          await q(...submit(HOST_A, INTAKE_TOKEN, request({ serviceKey: "interior_demolition" })))
        ).rows[0].result;
        expect(result.ok).toBe(true);
        expect(result.reference).toMatch(/^Q-[0-9A-F]{10}$/);
        // The anonymous caller gets a reference, not database ids.
        expect(Object.keys(result).sort()).toEqual(["ok", "reference"]);
        return result.reference as string;
      },
      { commit: true },
    );

    const [lead] = await db.admin<Record<string, unknown>>(
      `select l.business_id, l.stage, l.source, l.contact_email, l.service_key, l.site_id is not null as has_site,
              c.business_id as customer_business, c.consent_to_contact, c.marketing_consent
         from public.leads l join public.customers c on c.id = l.customer_id
        where l.reference = $1`,
      [reference],
    );
    expect(lead).toMatchObject({
      business_id: ALPHA,
      customer_business: ALPHA,
      stage: "new",
      source: "website_form",
      contact_email: "jordan@example.com",
      service_key: "interior_demolition",
      has_site: true,
      consent_to_contact: true,
      marketing_consent: false,
    });

    // Business B cannot see it.
    await db.as("operator_bravo", async (q) => {
      expect(
        (await q("select 1 from public.leads where reference = $1", [reference])).rowCount,
      ).toBe(0);
    });
    await db.as("operator_alpha", async (q) => {
      expect(
        (await q("select 1 from public.leads where reference = $1", [reference])).rowCount,
      ).toBe(1);
    });
  });

  it("keeps the same person separate in each business", async () => {
    await db.asAnon(
      async (q) => {
        await q(
          ...submit(
            HOST_A,
            INTAKE_TOKEN,
            request({ email: "shared@example.com", phone: "+14165550177" }),
            "c-a",
          ),
        );
        await q(
          ...submit(
            HOST_B,
            INTAKE_TOKEN,
            request({ email: "shared@example.com", phone: "+14165550177" }),
            "c-b",
          ),
        );
        // A second request to the same business reuses that business's customer record.
        await q(
          ...submit(
            HOST_A,
            INTAKE_TOKEN,
            request({ email: "shared@example.com", phone: "+14165550177" }),
            "c-a",
          ),
        );
      },
      { commit: true },
    );
    const rows = await db.admin<{ business_id: string; customers: number; leads: number }>(
      `select c.business_id, count(distinct c.id)::int as customers, count(l.id)::int as leads
         from public.customers c join public.leads l on l.customer_id = c.id
        where c.email = 'shared@example.com' group by 1 order by 3 desc`,
    );
    expect(rows).toEqual([
      { business_id: ALPHA, customers: 1, leads: 2 },
      { business_id: BRAVO, customers: 1, leads: 1 },
    ]);
  });

  it("refuses submissions without the website server's token", async () => {
    await db.asAnon(async (q) => {
      expect(await sqlState(q(...submit(HOST_A, null, request())))).toBe(DENIED);
      expect(
        await sqlState(q(...submit(HOST_A, "wrong-token-wrong-token-wrong-token-", request()))),
      ).toBe(DENIED);
      expect(await sqlState(q(...submit(HOST_A, "", request())))).toBe(DENIED);
    });
  });

  it("refuses submissions for unknown or offline sites", async () => {
    await db.asAnon(async (q) => {
      expect(await sqlState(q(...submit("nobody.example", INTAKE_TOKEN, request())))).toBe("PT404");
    });
    await db.admin("update public.sites set status = 'draft' where business_id = $1", [BRAVO]);
    await db.asAnon(async (q) => {
      expect(await sqlState(q(...submit(HOST_B, INTAKE_TOKEN, request())))).toBe("PT404");
    });
    await db.admin("update public.sites set status = 'published' where business_id = $1", [BRAVO]);
  });

  it("validates the request even if the website did not", async () => {
    const invalid: Record<string, unknown>[] = [
      { name: "J" },
      { phone: null, email: null },
      { phone: "555-0123" },
      { email: "not-an-email" },
      { description: "too short" },
      { consentToContact: false },
    ];
    await db.asAnon(async (q) => {
      for (const overrides of invalid) {
        expect(
          await sqlState(q(...submit(HOST_A, INTAKE_TOKEN, request(overrides)))),
          JSON.stringify(overrides),
        ).toBe("22023");
      }
    });
  });

  it("records marketing consent only when given, and never withdraws it on a later request", async () => {
    await db.asAnon(
      async (q) => {
        await q(
          ...submit(
            HOST_A,
            INTAKE_TOKEN,
            request({ email: "consent@example.com", phone: null, marketingConsent: true }),
            "c-1",
          ),
        );
        await q(
          ...submit(
            HOST_A,
            INTAKE_TOKEN,
            request({ email: "consent@example.com", phone: null, marketingConsent: false }),
            "c-1",
          ),
        );
      },
      { commit: true },
    );
    const [customer] = await db.admin<Record<string, unknown>>(
      "select marketing_consent, marketing_consent_source, marketing_consent_at is not null as stamped from public.customers where email = 'consent@example.com'",
    );
    expect(customer).toEqual({
      marketing_consent: true,
      marketing_consent_source: "website_form",
      stamped: true,
    });
  });

  it("only accepts attachments under the site's own upload folder", async () => {
    const { id: siteA } = await db.adminOne<{ id: string }>(
      "select id from public.sites where business_id = $1",
      [ALPHA],
    );
    const { id: siteB } = await db.adminOne<{ id: string }>(
      "select id from public.sites where business_id = $1",
      [BRAVO],
    );
    const file = (path: string) => ({
      path,
      name: "photo.jpg",
      mimeType: "image/jpeg",
      sizeBytes: 1024,
    });

    const reference = await db.asAnon(
      async (q) =>
        (
          await q(
            ...submit(
              HOST_A,
              INTAKE_TOKEN,
              request({
                email: "photos@example.com",
                attachments: [
                  file(`${siteA}/upload-1/garage.jpg`),
                  file(`${siteB}/upload-1/other-business.jpg`),
                  file(`${siteA}/../escape.jpg`),
                ],
              }),
              "c-photos",
            ),
          )
        ).rows[0].result.reference as string,
      { commit: true },
    );
    const rows = await db.admin<{ path: string }>(
      "select a.path from public.lead_attachments a join public.leads l on l.id = a.lead_id where l.reference = $1",
      [reference],
    );
    expect(rows.map((row) => row.path)).toEqual([`${siteA}/upload-1/garage.jpg`]);
  });

  it("throttles repeated submissions from one client and caps each site per hour", async () => {
    await db.asAnon(async (q) => {
      for (let i = 0; i < 5; i += 1) {
        expect(
          await sqlState(
            q(...submit(HOST_B, INTAKE_TOKEN, request({ email: `t${i}@example.com` }), "flood")),
          ),
        ).toBeNull();
      }
      expect(await sqlState(q(...submit(HOST_B, INTAKE_TOKEN, request(), "flood")))).toBe("PT429");
      // A different client is still served.
      expect(
        await sqlState(q(...submit(HOST_B, INTAKE_TOKEN, request(), "someone-else"))),
      ).toBeNull();
    });

    // Site-wide ceiling, whatever client keys an attacker invents.
    const { id: siteB } = await db.adminOne<{ id: string }>(
      "select id from public.sites where business_id = $1",
      [BRAVO],
    );
    await db.admin(
      "insert into private.intake_throttle (site_id, bucket, client_key, hits) values ($1, date_trunc('hour', now()), '*', 60) on conflict (site_id, bucket, client_key) do update set hits = 60",
      [siteB],
    );
    await db.asAnon(async (q) => {
      expect(await sqlState(q(...submit(HOST_B, INTAKE_TOKEN, request(), "fresh-client")))).toBe(
        "PT429",
      );
    });
  });

  it("gives the anonymous caller no way to read what was submitted", async () => {
    await db.asAnon(async (q) => {
      expect(await sqlState(q("select * from public.leads"))).toBe(DENIED);
      expect(await sqlState(q("select * from public.customers"))).toBe(DENIED);
      expect(await sqlState(q("select public.has_permission(null, 'lead.read')"))).toBe(DENIED);
      expect(
        await sqlState(
          q("select private.set_intake_token('attacker-chosen-token-000000000000000')"),
        ),
      ).toBe(DENIED);
    });
  });

  it("fails closed when no intake token has been configured", async () => {
    await db.admin("delete from private.intake_tokens");
    await db.asAnon(async (q) => {
      expect(await sqlState(q(...submit(HOST_A, INTAKE_TOKEN, request())))).toBe(DENIED);
    });
    await db.admin("select private.set_intake_token($1)", [INTAKE_TOKEN]);
  });
});
