import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SectionPlaceholder } from "@/components/section-placeholder";
import { findSectionByPath } from "@/lib/navigation";

interface SectionPageProps {
  params: Promise<{ section: string[] }>;
}

/**
 * One route for every section that is not built yet. Only the exact paths in
 * the section registry render; anything else is a 404. As a section is built
 * in a later phase it gets its own route folder, which takes priority over
 * this catch-all.
 */
async function resolveSection({ params }: SectionPageProps) {
  const { section: segments } = await params;
  const section = findSectionByPath(`/${segments.join("/")}`);
  // "/" belongs to (dashboard)/page.tsx and can never reach this route.
  return section && section.path !== "/" ? section : undefined;
}

export async function generateMetadata(props: SectionPageProps): Promise<Metadata> {
  const section = await resolveSection(props);
  return { title: section ? section.title : "Page not found" };
}

export default async function SectionPage(props: SectionPageProps) {
  const section = await resolveSection(props);
  if (!section) notFound();
  return <SectionPlaceholder section={section} />;
}
