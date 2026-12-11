import {
  DASHBOARD_SECTIONS,
  SECTION_GROUP_LABELS,
  type DashboardSection,
  type DashboardSectionKey,
} from "@dbn/core";
import { isSectionActive } from "./section-path";

export type SectionGroup = DashboardSection["group"];

/** What the navigation needs to draw one link. Plain data, safe to pass to client components. */
export interface NavigationItem {
  key: DashboardSectionKey;
  title: string;
  path: string;
}

export interface NavigationGroup {
  group: SectionGroup;
  label: string;
  items: NavigationItem[];
}

/**
 * The dashboard navigation, straight from the section registry in @dbn/core.
 * Groups appear in the order of SECTION_GROUP_LABELS, sections in registry order.
 *
 * Phase 1 will filter this by the signed-in person's permissions. Until then
 * every section is listed, and every section is a placeholder.
 */
export const NAVIGATION_GROUPS: readonly NavigationGroup[] = (
  Object.keys(SECTION_GROUP_LABELS) as SectionGroup[]
).map((group) => ({
  group,
  label: SECTION_GROUP_LABELS[group],
  items: DASHBOARD_SECTIONS.filter((section) => section.group === group).map(
    ({ key, title, path }) => ({ key, title, path }),
  ),
}));

export function findSectionByPath(path: string): DashboardSection | undefined {
  return DASHBOARD_SECTIONS.find((section) => section.path === path);
}

/** The section a pathname belongs to, if any. */
export function findActiveSection(pathname: string): DashboardSection | undefined {
  return DASHBOARD_SECTIONS.find((section) => isSectionActive(pathname, section.path));
}
