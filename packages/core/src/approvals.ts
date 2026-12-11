import type { Permission } from "./permissions";

/**
 * Actions that never run without a human decision. A person may approve a
 * request only if they hold the permission to perform that action themselves.
 * Agents can create requests; they can never decide them.
 */
export interface ApprovalActionType {
  label: string;
  description: string;
  requiredPermission: Permission;
  risk: "medium" | "high";
}

export const APPROVAL_ACTION_TYPES = {
  production_deploy: {
    label: "Production deployment",
    description: "Release code or configuration to a live website or the command centre.",
    requiredPermission: "website.deploy",
    risk: "high",
  },
  website_publish: {
    label: "Publish website page",
    description: "Make a new or changed website page public.",
    requiredPermission: "website.publish",
    risk: "medium",
  },
  content_publish: {
    label: "Publish content",
    description: "Publish an article, service description or FAQ.",
    requiredPermission: "content.publish",
    risk: "medium",
  },
  gbp_profile_change: {
    label: "Google Business Profile change",
    description: "Change name, address, phone, hours, categories or services on a profile.",
    requiredPermission: "gbp.publish",
    risk: "high",
  },
  gbp_post_publish: {
    label: "Google post",
    description: "Publish a post or photo to a Google Business Profile.",
    requiredPermission: "gbp.publish",
    risk: "medium",
  },
  review_reply_publish: {
    label: "Review reply",
    description: "Publish a reply to a customer review.",
    requiredPermission: "gbp.publish",
    risk: "medium",
  },
  customer_communication: {
    label: "Customer communication",
    description: "Send an email or text message to a lead or customer.",
    requiredPermission: "lead.manage",
    risk: "medium",
  },
  ad_spend: {
    label: "Paid advertising",
    description: "Start a campaign or change an advertising budget.",
    requiredPermission: "finance.approve_spend",
    risk: "high",
  },
  purchase: {
    label: "Purchase",
    description: "Buy a domain, subscription, service or anything else that costs money.",
    requiredPermission: "finance.approve_spend",
    risk: "high",
  },
  lead_transfer: {
    label: "Lead transfer",
    description: "Share a lead with another business. Requires recorded customer consent.",
    requiredPermission: "lead.transfer",
    risk: "high",
  },
  access_change: {
    label: "Access change",
    description: "Grant, change or revoke a person's role.",
    requiredPermission: "user.manage",
    risk: "high",
  },
  domain_change: {
    label: "Domain or DNS change",
    description: "Change DNS records or move a domain.",
    requiredPermission: "domain.manage",
    risk: "high",
  },
  business_launch: {
    label: "Business launch",
    description: "Approve a newly onboarded business to go live.",
    requiredPermission: "business.approve",
    risk: "high",
  },
} as const satisfies Record<string, ApprovalActionType>;

export type ApprovalActionKey = keyof typeof APPROVAL_ACTION_TYPES;

export const APPROVAL_ACTION_KEYS = Object.keys(APPROVAL_ACTION_TYPES) as ApprovalActionKey[];

export const APPROVAL_STATUSES = [
  "pending",
  "approved",
  "rejected",
  "expired",
  "cancelled",
  "executed",
  "failed",
] as const;

export type ApprovalStatus = (typeof APPROVAL_STATUSES)[number];
