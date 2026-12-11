import { DASHBOARD_SECTIONS, SECTION_GROUP_LABELS } from "@dbn/core";
import { describe, expect, it } from "vitest";
import { NAVIGATION_GROUPS, findActiveSection, findSectionByPath } from "./navigation";
import { isSectionActive } from "./section-path";

describe("NAVIGATION_GROUPS", () => {
  it("contains every registered section exactly once", () => {
    const keys = NAVIGATION_GROUPS.flatMap((group) => group.items.map((item) => item.key));
    expect(keys).toHaveLength(DASHBOARD_SECTIONS.length);
    expect(new Set(keys).size).toBe(DASHBOARD_SECTIONS.length);
    expect(keys).toHaveLength(17);
  });

  it("uses the group labels from the registry and has no empty group", () => {
    for (const group of NAVIGATION_GROUPS) {
      expect(group.label).toBe(SECTION_GROUP_LABELS[group.group]);
      expect(group.items.length).toBeGreaterThan(0);
    }
    expect(NAVIGATION_GROUPS.map((group) => group.group)).toEqual(
      Object.keys(SECTION_GROUP_LABELS),
    );
  });

  it("puts each section under its own group, with the registry's title and path", () => {
    for (const group of NAVIGATION_GROUPS) {
      for (const item of group.items) {
        const section = DASHBOARD_SECTIONS.find((candidate) => candidate.key === item.key);
        expect(section?.group).toBe(group.group);
        expect(item.title).toBe(section?.title);
        expect(item.path).toBe(section?.path);
      }
    }
  });

  it("gives every section its own path", () => {
    const paths = NAVIGATION_GROUPS.flatMap((group) => group.items.map((item) => item.path));
    expect(new Set(paths).size).toBe(paths.length);
  });
});

describe("findSectionByPath", () => {
  it("finds a section by its exact path", () => {
    expect(findSectionByPath("/")?.key).toBe("portfolio");
    expect(findSectionByPath("/leads")?.key).toBe("leads");
    expect(findSectionByPath("/google-business-profiles")?.key).toBe("gbp");
  });

  it("returns undefined for anything else", () => {
    expect(findSectionByPath("/nope")).toBeUndefined();
    expect(findSectionByPath("/leads/123")).toBeUndefined();
    expect(findSectionByPath("/Leads")).toBeUndefined();
    expect(findSectionByPath("leads")).toBeUndefined();
    expect(findSectionByPath("")).toBeUndefined();
  });
});

describe("isSectionActive", () => {
  it("matches the overview only on the root path", () => {
    expect(isSectionActive("/", "/")).toBe(true);
    expect(isSectionActive("/leads", "/")).toBe(false);
  });

  it("matches a section on its own path and on paths underneath it", () => {
    expect(isSectionActive("/leads", "/leads")).toBe(true);
    expect(isSectionActive("/leads/123", "/leads")).toBe(true);
  });

  it("does not match a different section that shares a prefix", () => {
    expect(isSectionActive("/leads-archive", "/leads")).toBe(false);
    expect(isSectionActive("/seo", "/settings")).toBe(false);
  });
});

describe("findActiveSection", () => {
  it("marks at most one section active for any path", () => {
    for (const path of ["/", "/leads", "/leads/123", "/settings", "/unknown"]) {
      const active = DASHBOARD_SECTIONS.filter((section) => isSectionActive(path, section.path));
      expect(active.length).toBeLessThanOrEqual(1);
    }
    expect(findActiveSection("/leads/123")?.key).toBe("leads");
    expect(findActiveSection("/unknown")).toBeUndefined();
  });
});
