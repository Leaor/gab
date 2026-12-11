import { DASHBOARD_SECTIONS, type DashboardSectionKey } from "@dbn/core";

/**
 * Which outside services the platform is connected to.
 *
 * "Configured" means only that every variable the integration needs has a
 * value. Nothing here contacts the service, and nothing here returns, stores or
 * logs a value: the result carries variable NAMES only.
 */

export type IntegrationKey =
  "supabase" | "cloudflare" | "vercel" | "resend" | "google_oauth" | "anthropic";

export interface IntegrationStatus {
  key: IntegrationKey;
  name: string;
  /** What the integration is for, in plain language. */
  purpose: string;
  /** True when every required variable has a non-blank value. */
  configured: boolean;
  /** Names of the required variables that are not set. */
  missing: string[];
  /** The first roadmap phase that needs this integration. */
  phase: number;
}

interface IntegrationDefinition {
  key: IntegrationKey;
  name: string;
  purpose: string;
  variables: readonly string[];
  /**
   * The dashboard section that first depends on this integration. The phase is
   * taken from the section registry in @dbn/core, so it cannot drift from the
   * roadmap recorded there.
   */
  firstNeededBy: DashboardSectionKey;
}

const INTEGRATIONS: readonly IntegrationDefinition[] = [
  {
    key: "supabase",
    name: "Supabase",
    purpose: "Database and sign-in. Nothing else works without it.",
    variables: ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY"],
    firstNeededBy: "portfolio",
  },
  {
    key: "cloudflare",
    name: "Cloudflare",
    purpose: "DNS for each business domain.",
    variables: ["CLOUDFLARE_API_TOKEN"],
    firstNeededBy: "domains",
  },
  {
    key: "vercel",
    name: "Vercel",
    purpose: "Hosting and deployments for the business websites.",
    variables: ["VERCEL_TOKEN"],
    firstNeededBy: "websites",
  },
  {
    key: "resend",
    name: "Resend",
    purpose: "Sends email, such as alerts about new leads.",
    variables: ["RESEND_API_KEY"],
    firstNeededBy: "notifications",
  },
  {
    key: "google_oauth",
    name: "Google OAuth",
    purpose: "Access to Google Business Profiles.",
    variables: ["GOOGLE_OAUTH_CLIENT_ID", "GOOGLE_OAUTH_CLIENT_SECRET"],
    firstNeededBy: "gbp",
  },
  {
    key: "anthropic",
    name: "Anthropic",
    purpose: "Runs the AI agents.",
    variables: ["ANTHROPIC_API_KEY"],
    firstNeededBy: "agents",
  },
];

function phaseOf(sectionKey: DashboardSectionKey): number {
  const section = DASHBOARD_SECTIONS.find((candidate) => candidate.key === sectionKey);
  if (!section) throw new Error(`Unknown dashboard section: ${sectionKey}`);
  return section.phase;
}

function hasValue(value: string | undefined): boolean {
  return typeof value === "string" && value.trim() !== "";
}

export function getIntegrationStatuses(
  env: Readonly<Record<string, string | undefined>>,
): IntegrationStatus[] {
  return INTEGRATIONS.map((integration) => {
    const missing = integration.variables.filter((name) => !hasValue(env[name]));
    return {
      key: integration.key,
      name: integration.name,
      purpose: integration.purpose,
      configured: missing.length === 0,
      missing,
      phase: phaseOf(integration.firstNeededBy),
    };
  });
}
