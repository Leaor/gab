/** Lead pipeline: New Lead → Contacted → Site Visit → Estimate Sent → Negotiation → Won → Scheduled → Completed, or Lost. */
export const LEAD_STAGES = [
  "new",
  "contacted",
  "site_visit",
  "estimate_sent",
  "negotiation",
  "won",
  "scheduled",
  "completed",
  "lost",
] as const;

export type LeadStage = (typeof LEAD_STAGES)[number];

export const LEAD_STAGE_LABELS: Record<LeadStage, string> = {
  new: "New Lead",
  contacted: "Contacted",
  site_visit: "Site Visit",
  estimate_sent: "Estimate Sent",
  negotiation: "Negotiation",
  won: "Won",
  scheduled: "Scheduled",
  completed: "Completed",
  lost: "Lost",
};

/** Stages where the sale is still being worked. */
export const OPEN_STAGES: readonly LeadStage[] = [
  "new",
  "contacted",
  "site_visit",
  "estimate_sent",
  "negotiation",
];

/** Stages that count as a sale for conversion reporting. */
export const WON_STAGES: readonly LeadStage[] = ["won", "scheduled", "completed"];

const SALES_ORDER: readonly LeadStage[] = [...OPEN_STAGES, "won"];

export function isLeadStage(value: unknown): value is LeadStage {
  return typeof value === "string" && (LEAD_STAGES as readonly string[]).includes(value);
}

/**
 * Stages a lead may move to from `from`.
 *
 *  - While open, a lead may move forward to any later sales stage (skipping is allowed:
 *    a phone quote can go straight from New Lead to Estimate Sent).
 *  - Negotiation may go back to Estimate Sent when a revised estimate is issued.
 *  - Won → Scheduled or Completed; Scheduled → Completed.
 *  - Anything except Completed can be marked Lost. Lost can be reopened to Contacted.
 */
export function allowedTransitions(from: LeadStage): LeadStage[] {
  if (from === "completed") return [];
  if (from === "lost") return ["contacted"];
  if (from === "won") return ["scheduled", "completed", "lost"];
  if (from === "scheduled") return ["completed", "lost"];

  const index = SALES_ORDER.indexOf(from);
  const forward = SALES_ORDER.slice(index + 1);
  const result: LeadStage[] = [...forward];
  if (from === "negotiation") result.unshift("estimate_sent");
  result.push("lost");
  return result;
}

export function canTransition(from: LeadStage, to: LeadStage): boolean {
  return allowedTransitions(from).includes(to);
}

export interface TransitionCheck {
  ok: boolean;
  reason?: string;
}

/** Validates a stage change, including the data the target stage requires. */
export function checkTransition(
  from: LeadStage,
  to: LeadStage,
  details: { lostReason?: string | null } = {},
): TransitionCheck {
  if (from === to) return { ok: false, reason: "The lead is already in this stage." };
  if (!canTransition(from, to)) {
    return {
      ok: false,
      reason: `A lead cannot move from ${LEAD_STAGE_LABELS[from]} to ${LEAD_STAGE_LABELS[to]}.`,
    };
  }
  if (to === "lost" && !details.lostReason?.trim()) {
    return { ok: false, reason: "Record why the lead was lost." };
  }
  return { ok: true };
}

export const LEAD_SOURCES = [
  "website_form",
  "phone",
  "google_business_profile",
  "referral",
  "paid_ads",
  "repeat_customer",
  "manual",
  "other",
] as const;

export type LeadSource = (typeof LEAD_SOURCES)[number];
