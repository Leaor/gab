import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SectionPlaceholder } from "@/components/section-placeholder";
import { findSectionByPath } from "@/lib/navigation";

const section = findSectionByPath("/");

export const metadata: Metadata = { title: section?.title };

/** Portfolio overview. A placeholder until Phase 1: it shows no figures because there are none. */
export default function PortfolioOverviewPage() {
  if (!section) notFound();
  return <SectionPlaceholder section={section} />;
}
