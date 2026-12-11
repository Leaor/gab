/**
 * Roles are assigned through memberships. A membership is either portfolio-wide
 * (no business) or scoped to a single business. The same matrix is enforced in
 * Postgres (see supabase/migrations) and a database test fails if they drift.
 */
export const ROLES = [
  "owner",
  "business_partner",
  "administrator",
  "developer",
  "marketing_manager",
  "business_operator",
  "read_only",
] as const;

export type Role = (typeof ROLES)[number];

/** Where a role may be assigned. */
export type RoleScope = "portfolio" | "business" | "either";

export interface RoleDefinition {
  role: Role;
  label: string;
  description: string;
  scope: RoleScope;
  /** Higher rank can manage memberships of lower rank. Owners can also manage owners. */
  rank: number;
  /** When true the role only takes effect on a session that passed a second factor. */
  requiresMfa: boolean;
}

export const ROLE_DEFINITIONS: Record<Role, RoleDefinition> = {
  owner: {
    role: "owner",
    label: "Owner",
    description:
      "Full control of the portfolio, including access management, system settings and spending approvals.",
    scope: "portfolio",
    rank: 100,
    requiresMfa: true,
  },
  business_partner: {
    role: "business_partner",
    label: "Business partner",
    description:
      "Full operational control of the portfolio. Cannot add or remove owners or other partners.",
    scope: "portfolio",
    rank: 90,
    requiresMfa: true,
  },
  administrator: {
    role: "administrator",
    label: "Administrator",
    description:
      "Runs day-to-day operations for the portfolio or one business. Cannot approve new businesses, approve spending or change system settings.",
    scope: "either",
    rank: 70,
    requiresMfa: true,
  },
  developer: {
    role: "developer",
    label: "Developer",
    description:
      "Builds and maintains websites, integrations and automations. No access to customer records or finances.",
    scope: "either",
    rank: 50,
    requiresMfa: false,
  },
  marketing_manager: {
    role: "marketing_manager",
    label: "Marketing manager",
    description:
      "Manages website content, SEO, Google Business Profiles and campaigns. Can read leads for attribution.",
    scope: "either",
    rank: 50,
    requiresMfa: false,
  },
  business_operator: {
    role: "business_operator",
    label: "Business operator",
    description:
      "Works the leads, customers, estimates and jobs of a single business. No portfolio access.",
    scope: "business",
    rank: 40,
    requiresMfa: false,
  },
  read_only: {
    role: "read_only",
    label: "Read-only user",
    description:
      "Can view non-sensitive operational data. No customer records, finances or administration by default.",
    scope: "either",
    rank: 10,
    requiresMfa: false,
  },
};

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

/** Whether a role may be assigned at the given scope. */
export function roleAllowedAtScope(role: Role, scope: "portfolio" | "business"): boolean {
  const allowed = ROLE_DEFINITIONS[role].scope;
  return allowed === "either" || allowed === scope;
}

/**
 * Whether someone holding `actor` may grant or revoke `target`.
 * Owners manage everyone; everyone else only manages strictly lower ranks.
 */
export function canManageRole(actor: Role, target: Role): boolean {
  if (actor === "owner") return true;
  return ROLE_DEFINITIONS[actor].rank > ROLE_DEFINITIONS[target].rank;
}
