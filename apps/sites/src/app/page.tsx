import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { formatPhone, normalizePhone } from "@dbn/core";
import { publicEnv } from "@/lib/env";
import { getRequestSite } from "@/lib/request-site";
import { UNAVAILABLE_METADATA } from "@/lib/unavailable";

/**
 * Placeholder home page for a tenant.
 *
 * Phase 0 proves the path from hostname to database to page, and nothing more.
 * Everything shown comes from the published site bundle; there is no sample
 * content. Styling is neutral and minimal on purpose: per-business themes, the
 * full page set, forms, the sitemap and structured data are Phase 2.
 */

export async function generateMetadata(): Promise<Metadata> {
  const site = await getRequestSite();
  // No tenant: the same neutral, unindexed metadata as the not-found page.
  if (!site) return UNAVAILABLE_METADATA;

  return {
    title: site.business.name,
    description: site.business.description ?? undefined,
    // Only the production deployment may be indexed. Previews and staging never are.
    robots:
      publicEnv.NEXT_PUBLIC_APP_ENV === "production"
        ? { index: true, follow: true }
        : { index: false, follow: false },
  };
}

export default async function HomePage() {
  const site = await getRequestSite();
  // Known limitation (Next.js 16.5): when notFound() is thrown from a page that
  // is rendered per request, the server answers 404 with the right <title> and
  // noindex, but an EMPTY body; the browser then draws not-found.tsx. Without
  // JavaScript the visitor sees a blank page. Unmatched paths (/anything) are
  // not affected: they get the not-found page as HTML. Phase 2 decides how
  // tenant pages are cached, and should settle this at the same time.
  if (!site) notFound();

  const { business, services, service_areas: serviceAreas } = site;
  // A link needs a dialable number. Anything else is shown as plain text.
  const dialable = normalizePhone(business.phone);

  return (
    <main className="mx-auto w-full max-w-2xl px-5 py-10 sm:py-16">
      <h1 className="text-3xl font-bold tracking-tight text-balance sm:text-4xl">
        {business.name}
      </h1>

      {business.description ? (
        <p className="mt-4 text-lg leading-relaxed text-neutral-700">{business.description}</p>
      ) : null}

      {business.phone ? (
        <p className="mt-6">
          {dialable ? (
            <a
              href={`tel:${dialable}`}
              className="inline-flex min-h-12 items-center rounded-md bg-neutral-900 px-5 text-lg font-semibold text-white hover:bg-neutral-700"
            >
              Call {formatPhone(dialable)}
            </a>
          ) : (
            <span className="text-lg font-semibold">{business.phone}</span>
          )}
        </p>
      ) : null}

      {services.length > 0 ? (
        <section aria-labelledby="services-heading" className="mt-12">
          <h2 id="services-heading" className="text-2xl font-bold tracking-tight">
            Services
          </h2>
          <ul className="mt-4 divide-y divide-neutral-200 border-y border-neutral-200">
            {services.map((service) => (
              <li key={service.key} className="py-4">
                <h3 className="text-lg font-semibold">{service.name}</h3>
                <p className="mt-1 leading-relaxed text-neutral-700">{service.summary}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {serviceAreas.length > 0 ? (
        <section aria-labelledby="service-areas-heading" className="mt-12">
          <h2 id="service-areas-heading" className="text-2xl font-bold tracking-tight">
            Service areas
          </h2>
          <ul className="mt-4 grid gap-x-8 gap-y-2 sm:grid-cols-2">
            {serviceAreas.map((area) => (
              <li key={`${area.name}-${area.province}`}>
                {area.name}, {area.province}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </main>
  );
}
