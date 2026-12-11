import type { Permission } from "./permissions";

/** The command centre's dashboard sections. `phase` is the roadmap phase that delivers it. */
export interface DashboardSection {
  key: string;
  title: string;
  path: string;
  description: string;
  /** Permission needed to see the section. */
  permission: Permission;
  /** "portfolio" sections need a portfolio-wide membership. */
  scope: "portfolio" | "business";
  group: "overview" | "operations" | "growth" | "platform" | "administration";
  phase: number;
}

export const DASHBOARD_SECTIONS = [
  {
    key: "portfolio",
    title: "Portfolio overview",
    path: "/",
    description: "Combined performance of every business.",
    permission: "portfolio.read",
    scope: "portfolio",
    group: "overview",
    phase: 1,
  },
  {
    key: "businesses",
    title: "Businesses",
    path: "/businesses",
    description: "Onboard, configure and review each business.",
    permission: "business.read",
    scope: "business",
    group: "overview",
    phase: 1,
  },
  {
    key: "leads",
    title: "Leads",
    path: "/leads",
    description: "Quote requests and the sales pipeline.",
    permission: "lead.read",
    scope: "business",
    group: "operations",
    phase: 3,
  },
  {
    key: "customers",
    title: "Customers",
    path: "/customers",
    description: "Customer records, estimates and jobs.",
    permission: "customer.read",
    scope: "business",
    group: "operations",
    phase: 3,
  },
  {
    key: "tasks",
    title: "Tasks",
    path: "/tasks",
    description: "Work assigned to people and agents.",
    permission: "task.read",
    scope: "business",
    group: "operations",
    phase: 1,
  },
  {
    key: "finance",
    title: "Revenue and expenses",
    path: "/finance",
    description: "Income, costs and profitability.",
    permission: "finance.read",
    scope: "business",
    group: "operations",
    phase: 6,
  },
  {
    key: "websites",
    title: "Websites",
    path: "/websites",
    description: "Site configuration, pages and publishing.",
    permission: "website.read",
    scope: "business",
    group: "growth",
    phase: 2,
  },
  {
    key: "gbp",
    title: "Google Business Profiles",
    path: "/google-business-profiles",
    description: "Profile health, reviews and posts.",
    permission: "gbp.read",
    scope: "business",
    group: "growth",
    phase: 4,
  },
  {
    key: "seo",
    title: "SEO analytics",
    path: "/seo",
    description: "Keywords, audits and scorecards.",
    permission: "seo.read",
    scope: "business",
    group: "growth",
    phase: 6,
  },
  {
    key: "campaigns",
    title: "Marketing campaigns",
    path: "/campaigns",
    description: "Campaign plans, budgets and results.",
    permission: "campaign.read",
    scope: "business",
    group: "growth",
    phase: 6,
  },
  {
    key: "domains",
    title: "Domains",
    path: "/domains",
    description: "Registrations, DNS and certificates.",
    permission: "domain.read",
    scope: "business",
    group: "platform",
    phase: 2,
  },
  {
    key: "agents",
    title: "AI agents",
    path: "/agents",
    description: "Agent roles, status and recent activity.",
    permission: "agent.read",
    scope: "portfolio",
    group: "platform",
    phase: 5,
  },
  {
    key: "automation",
    title: "Automation centre",
    path: "/automation",
    description: "Workflows, approvals, limits and the pause switch.",
    permission: "automation.read",
    scope: "business",
    group: "platform",
    phase: 5,
  },
  {
    key: "notifications",
    title: "Notifications",
    path: "/notifications",
    description: "Alerts that need attention.",
    permission: "business.read",
    scope: "business",
    group: "platform",
    phase: 3,
  },
  {
    key: "audit",
    title: "Activity and audit logs",
    path: "/audit",
    description: "Who changed what, and when.",
    permission: "audit.read",
    scope: "business",
    group: "administration",
    phase: 1,
  },
  {
    key: "users",
    title: "User permissions",
    path: "/users",
    description: "People, roles and access.",
    permission: "user.read",
    scope: "business",
    group: "administration",
    phase: 1,
  },
  {
    key: "settings",
    title: "System settings",
    path: "/settings",
    description: "Integrations, security and platform configuration.",
    permission: "settings.read",
    scope: "portfolio",
    group: "administration",
    phase: 1,
  },
] as const satisfies readonly DashboardSection[];

export type DashboardSectionKey = (typeof DASHBOARD_SECTIONS)[number]["key"];

export const SECTION_GROUP_LABELS: Record<DashboardSection["group"], string> = {
  overview: "Overview",
  operations: "Operations",
  growth: "Growth",
  platform: "Platform",
  administration: "Administration",
};
