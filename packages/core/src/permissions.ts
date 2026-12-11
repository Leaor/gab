import { ROLES, ROLE_DEFINITIONS, type Role } from "./roles";

/**
 * Permission scope:
 *  - "portfolio": only meaningful on a portfolio-wide membership.
 *  - "business": checked against the business a record belongs to. A portfolio-wide
 *    membership holding the permission has it for every business.
 */
export type PermissionScope = "portfolio" | "business";

export interface PermissionDefinition {
  description: string;
  scope: PermissionScope;
}

export const PERMISSIONS = {
  "portfolio.read": { scope: "portfolio", description: "View combined portfolio analytics." },

  "business.read": { scope: "business", description: "View business details." },
  "business.create": { scope: "portfolio", description: "Start onboarding a new business." },
  "business.manage": { scope: "business", description: "Edit business details and onboarding." },
  "business.approve": {
    scope: "portfolio",
    description: "Approve a business for launch or change its lifecycle status.",
  },

  "user.read": { scope: "business", description: "View team members and their roles." },
  "user.manage": { scope: "business", description: "Invite people and assign roles." },

  "website.read": { scope: "business", description: "View website configuration and pages." },
  "website.manage": { scope: "business", description: "Edit website configuration and drafts." },
  "website.publish": { scope: "business", description: "Publish website pages publicly." },
  "website.deploy": { scope: "business", description: "Approve production deployments." },

  "domain.read": { scope: "business", description: "View domains and DNS status." },
  "domain.manage": { scope: "business", description: "Add or change domains." },

  "media.read": { scope: "business", description: "View logos, photos and documents." },
  "media.manage": { scope: "business", description: "Upload and edit media." },

  "gbp.read": { scope: "business", description: "View Google Business Profile data and reviews." },
  "gbp.manage": { scope: "business", description: "Prepare profile changes, posts and replies." },
  "gbp.publish": {
    scope: "business",
    description: "Approve publication of profile changes, posts and review replies.",
  },

  "seo.read": { scope: "business", description: "View SEO data, audits and scorecards." },
  "seo.manage": { scope: "business", description: "Manage keywords, audits and citations." },

  "content.read": { scope: "business", description: "View content drafts and proposals." },
  "content.manage": { scope: "business", description: "Create and edit content." },
  "content.publish": { scope: "business", description: "Approve content for publication." },

  "lead.read": { scope: "business", description: "View leads and their history." },
  "lead.manage": { scope: "business", description: "Work leads: update, assign, follow up." },
  "lead.transfer": {
    scope: "business",
    description: "Authorise sharing a lead with another business (customer consent required).",
  },

  "customer.read": { scope: "business", description: "View customer records." },
  "customer.manage": { scope: "business", description: "Create and edit customer records." },

  "estimate.read": { scope: "business", description: "View estimates." },
  "estimate.manage": { scope: "business", description: "Create, edit and send estimates." },

  "job.read": { scope: "business", description: "View scheduled and completed jobs." },
  "job.manage": { scope: "business", description: "Schedule and update jobs." },

  "finance.read": { scope: "business", description: "View revenue and expenses." },
  "finance.manage": { scope: "business", description: "Record revenue and expenses." },
  "finance.approve_spend": {
    scope: "business",
    description: "Approve purchases and paid advertising spend.",
  },

  "campaign.read": { scope: "business", description: "View marketing campaigns." },
  "campaign.manage": { scope: "business", description: "Plan and edit marketing campaigns." },

  "task.read": { scope: "business", description: "View tasks." },
  "task.manage": { scope: "business", description: "Create, assign and complete tasks." },

  "agent.read": { scope: "portfolio", description: "View AI agents and their activity." },
  "agent.manage": { scope: "portfolio", description: "Configure, pause or disable AI agents." },

  "automation.read": { scope: "business", description: "View workflows and run history." },
  "automation.manage": { scope: "portfolio", description: "Configure workflows and limits." },
  "automation.pause": {
    scope: "portfolio",
    description: "Use the global automation pause switch.",
  },

  "approval.read": { scope: "business", description: "View the approval queue." },

  "audit.read": { scope: "business", description: "View activity and audit logs." },

  "integration.read": { scope: "business", description: "View integration connection status." },
  "integration.manage": { scope: "business", description: "Connect or disconnect integrations." },

  "settings.read": { scope: "portfolio", description: "View system settings." },
  "settings.manage": { scope: "portfolio", description: "Change system settings." },
} as const satisfies Record<string, PermissionDefinition>;

export type Permission = keyof typeof PERMISSIONS;

export const PERMISSION_KEYS = Object.keys(PERMISSIONS) as Permission[];

export function isPermission(value: unknown): value is Permission {
  return typeof value === "string" && value in PERMISSIONS;
}

const ALL = PERMISSION_KEYS;

function allExcept(...excluded: Permission[]): Permission[] {
  return ALL.filter((permission) => !excluded.includes(permission));
}

/**
 * Default role → permission matrix. Changes here must ship with a migration
 * (run `pnpm --filter @dbn/db gen:reference`), so every change is reviewed in a PR.
 */
export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  owner: ALL,
  business_partner: ALL,
  administrator: allExcept("business.approve", "finance.approve_spend", "settings.manage"),
  developer: [
    "business.read",
    "website.read",
    "website.manage",
    "domain.read",
    "domain.manage",
    "media.read",
    "media.manage",
    "seo.read",
    "content.read",
    "task.read",
    "task.manage",
    "agent.read",
    "automation.read",
    "automation.manage",
    "automation.pause",
    "approval.read",
    "integration.read",
    "integration.manage",
    "settings.read",
  ],
  marketing_manager: [
    "portfolio.read",
    "business.read",
    "website.read",
    "website.manage",
    "website.publish",
    "domain.read",
    "media.read",
    "media.manage",
    "gbp.read",
    "gbp.manage",
    "gbp.publish",
    "seo.read",
    "seo.manage",
    "content.read",
    "content.manage",
    "content.publish",
    "lead.read",
    "campaign.read",
    "campaign.manage",
    "task.read",
    "task.manage",
    "agent.read",
    "automation.read",
    "approval.read",
  ],
  business_operator: [
    "business.read",
    "website.read",
    "media.read",
    "media.manage",
    "gbp.read",
    "seo.read",
    "content.read",
    "lead.read",
    "lead.manage",
    "customer.read",
    "customer.manage",
    "estimate.read",
    "estimate.manage",
    "job.read",
    "job.manage",
    "finance.read",
    "campaign.read",
    "task.read",
    "task.manage",
    "approval.read",
  ],
  read_only: [
    "portfolio.read",
    "business.read",
    "website.read",
    "domain.read",
    "media.read",
    "gbp.read",
    "seo.read",
    "content.read",
    "estimate.read",
    "job.read",
    "campaign.read",
    "task.read",
    "agent.read",
    "automation.read",
    "approval.read",
  ],
};

export function roleHasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

/** A membership as the application sees it. `businessId: null` means portfolio-wide. */
export interface Membership {
  role: Role;
  businessId: string | null;
}

export interface AccessContext {
  memberships: readonly Membership[];
  /** True when the current session passed a second factor (Supabase `aal2`). */
  mfaVerified: boolean;
  /** Mirrors the `security.enforce_mfa` system setting. Defaults to true. */
  mfaEnforced?: boolean;
}

function effectiveMemberships(ctx: AccessContext): readonly Membership[] {
  const enforced = ctx.mfaEnforced ?? true;
  return ctx.memberships.filter(
    (m) => !enforced || !ROLE_DEFINITIONS[m.role].requiresMfa || ctx.mfaVerified,
  );
}

/**
 * Application-side mirror of the database check `authz.can(business_id, permission)`.
 * Use it to decide what to show. The database remains the enforcement point.
 *
 * `businessId: null` asks about portfolio scope and needs a portfolio-wide membership.
 */
export function can(
  ctx: AccessContext,
  businessId: string | null,
  permission: Permission,
): boolean {
  return effectiveMemberships(ctx).some((m) => {
    if (!roleHasPermission(m.role, permission)) return false;
    if (m.businessId === null) return true;
    return businessId !== null && m.businessId === businessId;
  });
}

/** Every role that holds a permission. Useful for documentation and tests. */
export function rolesWithPermission(permission: Permission): Role[] {
  return ROLES.filter((role) => roleHasPermission(role, permission));
}
