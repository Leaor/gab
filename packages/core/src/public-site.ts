import { z } from "zod";

/**
 * Shape of the data returned by the database functions `get_public_site` and
 * `get_public_page`. This is the contract between the database and the website
 * engine; a database test parses real function output with these schemas.
 */

const address = z.object({
  line1: z.string().nullish(),
  line2: z.string().nullish(),
  city: z.string().nullable(),
  province: z.string().nullable(),
  postal_code: z.string().nullish(),
  country: z.string(),
});

export const publicSiteSchema = z.object({
  site: z.object({
    id: z.uuid(),
    theme: z.record(z.string(), z.unknown()),
    settings: z.record(z.string(), z.unknown()),
    seo_defaults: z.record(z.string(), z.unknown()),
    published_at: z.string().nullable(),
  }),
  primary_hostname: z.string().nullable(),
  business: z.object({
    name: z.string(),
    slug: z.string(),
    description: z.string().nullable(),
    year_established: z.number().nullable(),
    phone: z.string().nullable(),
    email: z.string().nullable(),
    timezone: z.string(),
    brand: z.record(z.string(), z.unknown()),
    location_type: z.enum(["storefront", "service_area", "hybrid"]).nullable(),
    /** Street-level fields are present only for storefront and hybrid businesses. */
    address,
    /** True only while a liability policy on file is in force. */
    insured: z.boolean(),
  }),
  hours: z.array(
    z.object({
      day: z.number().int().min(0).max(6),
      closed: z.boolean(),
      opens: z.string().nullable(),
      closes: z.string().nullable(),
    }),
  ),
  services: z.array(
    z.object({
      key: z.string(),
      name: z.string(),
      slug: z.string(),
      category: z.string(),
      summary: z.string(),
      description: z.string().nullable(),
      price_note: z.string().nullable(),
      featured: z.boolean(),
    }),
  ),
  service_areas: z.array(
    z.object({
      name: z.string(),
      kind: z.string(),
      province: z.string(),
      primary: z.boolean(),
    }),
  ),
  social: z.array(z.object({ platform: z.string(), url: z.string() })),
  pages: z.array(
    z.object({
      path: z.string(),
      page_type: z.string(),
      title: z.string(),
      service_key: z.string().nullable(),
      noindex: z.boolean(),
      updated_at: z.string(),
    }),
  ),
});

export type PublicSite = z.infer<typeof publicSiteSchema>;

export const publicPageSchema = z.object({
  path: z.string(),
  page_type: z.string(),
  service_key: z.string().nullable(),
  title: z.string(),
  meta_title: z.string().nullable(),
  meta_description: z.string().nullable(),
  content: z.record(z.string(), z.unknown()),
  noindex: z.boolean(),
  published_at: z.string().nullable(),
  updated_at: z.string(),
});

export type PublicPage = z.infer<typeof publicPageSchema>;
