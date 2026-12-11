import type { ApprovalActionKey } from "./approvals";
import type { Permission } from "./permissions";

/**
 * Registry of AI agents and recurring workflows. It is the source for the
 * `agents` and `automation_workflows` tables and for AUTOMATIONS.md. The agent
 * prompts live in `.claude/agents/<key>.md`.
 */
export interface AgentDefinition {
  key: string;
  name: string;
  mission: string;
  /** Data the agent may read or change. Anything not listed is off limits. */
  permissions: readonly Permission[];
  /** Actions the agent prepares and submits to the approval queue. It never performs them itself. */
  proposes: readonly ApprovalActionKey[];
  /** Agent or role that takes over when the agent is blocked or out of scope. */
  escalatesTo: string;
  /** Default ceiling on runs per day across all workflows. */
  maxRunsPerDay: number;
}

export const AGENTS = [
  {
    key: "orchestrator",
    name: "Orchestrator Agent",
    mission:
      "Coordinates the other agents, assigns tasks, detects blockers and keeps the roadmap and handoff notes current.",
    permissions: [
      "portfolio.read",
      "business.read",
      "task.read",
      "task.manage",
      "agent.read",
      "automation.read",
      "approval.read",
    ],
    proposes: [],
    escalatesTo: "partners",
    maxRunsPerDay: 12,
  },
  {
    key: "website-dev",
    name: "Website Development Agent",
    mission:
      "Builds, maintains, tests and improves the website engine, each business website and the command centre.",
    permissions: [
      "business.read",
      "website.read",
      "website.manage",
      "domain.read",
      "media.read",
      "seo.read",
      "content.read",
      "task.read",
      "task.manage",
    ],
    proposes: ["production_deploy", "website_publish", "domain_change"],
    escalatesTo: "orchestrator",
    maxRunsPerDay: 12,
  },
  {
    key: "local-seo",
    name: "Local SEO Agent",
    mission:
      "Analyses rankings and Search Console data, audits pages and recommends improvements for local demolition searches. Its recommendations become tasks for the content and website agents.",
    permissions: [
      "business.read",
      "website.read",
      "seo.read",
      "seo.manage",
      "content.read",
      "gbp.read",
      "task.read",
      "task.manage",
    ],
    proposes: [],
    escalatesTo: "orchestrator",
    maxRunsPerDay: 8,
  },
  {
    key: "gbp",
    name: "Google Business Profile Agent",
    mission:
      "Monitors authorised profiles, flags issues and prepares posts, review replies and profile updates for approval.",
    permissions: [
      "business.read",
      "gbp.read",
      "gbp.manage",
      "media.read",
      "task.read",
      "task.manage",
    ],
    proposes: ["gbp_profile_change", "gbp_post_publish", "review_reply_publish"],
    escalatesTo: "orchestrator",
    maxRunsPerDay: 8,
  },
  {
    key: "content",
    name: "Content Agent",
    mission:
      "Writes original articles, service descriptions, FAQs and marketing material grounded in each business's real services.",
    permissions: [
      "business.read",
      "website.read",
      "content.read",
      "content.manage",
      "seo.read",
      "media.read",
      "task.read",
      "task.manage",
    ],
    proposes: ["content_publish", "website_publish"],
    escalatesTo: "orchestrator",
    maxRunsPerDay: 8,
  },
  {
    key: "lead-management",
    name: "Lead Management Agent",
    mission:
      "Keeps the pipeline tidy, surfaces overdue follow-ups and drafts customer communications for approval.",
    permissions: [
      "business.read",
      "lead.read",
      "lead.manage",
      "customer.read",
      "estimate.read",
      "job.read",
      "task.read",
      "task.manage",
    ],
    proposes: ["customer_communication"],
    escalatesTo: "orchestrator",
    maxRunsPerDay: 24,
  },
  {
    key: "competitor-intel",
    name: "Competitor Intelligence Agent",
    mission:
      "Researches publicly available competitor websites, services and positioning. Public sources only.",
    permissions: ["business.read", "seo.read", "seo.manage", "task.read", "task.manage"],
    proposes: [],
    escalatesTo: "orchestrator",
    maxRunsPerDay: 4,
  },
  {
    key: "devops",
    name: "DevOps Agent",
    mission:
      "Keeps deployments healthy, monitors uptime, verifies backups and investigates technical failures.",
    permissions: [
      "business.read",
      "website.read",
      "domain.read",
      "automation.read",
      "integration.read",
      "task.read",
      "task.manage",
    ],
    proposes: ["production_deploy", "domain_change", "purchase"],
    escalatesTo: "orchestrator",
    maxRunsPerDay: 24,
  },
  {
    key: "security",
    name: "Security Agent",
    mission:
      "Audits authentication, permissions, dependencies, secrets handling and database isolation.",
    permissions: [
      "business.read",
      "user.read",
      "audit.read",
      "integration.read",
      "automation.read",
      "settings.read",
      "task.read",
      "task.manage",
    ],
    proposes: ["access_change"],
    escalatesTo: "partners",
    maxRunsPerDay: 6,
  },
  {
    key: "qa",
    name: "Quality Assurance Agent",
    mission:
      "Tests websites, dashboards, forms, mobile layouts and newly shipped functionality before and after release.",
    permissions: [
      "business.read",
      "website.read",
      "seo.read",
      "lead.read",
      "task.read",
      "task.manage",
    ],
    proposes: [],
    escalatesTo: "orchestrator",
    maxRunsPerDay: 24,
  },
  {
    key: "finance",
    name: "Financial Intelligence Agent",
    mission:
      "Analyses revenue, operating expenses, customer acquisition cost and profitability by business and service area.",
    permissions: [
      "portfolio.read",
      "business.read",
      "finance.read",
      "campaign.read",
      "lead.read",
      "job.read",
      "task.read",
      "task.manage",
    ],
    proposes: [],
    escalatesTo: "partners",
    maxRunsPerDay: 12,
  },
] as const satisfies readonly AgentDefinition[];

export type AgentKey = (typeof AGENTS)[number]["key"];

export const AGENT_KEYS = AGENTS.map((agent) => agent.key) as AgentKey[];

export function getAgent(key: string): AgentDefinition | undefined {
  return AGENTS.find((agent) => agent.key === key);
}

export type WorkflowCadence = "daily" | "weekly" | "monthly";

/** Where a workflow executes. */
export type WorkflowRunner = "github_actions" | "claude_scheduled_task";

export interface WorkflowDefinition {
  key: string;
  name: string;
  cadence: WorkflowCadence;
  /** Five-field cron in UTC. */
  cron: string;
  agent: AgentKey;
  runner: WorkflowRunner;
  description: string;
  /** Integrations that must be connected before the workflow can do real work. */
  requires: readonly string[];
  maxRetries: number;
  /** "designed": specified but not built. "implemented": built and tested. */
  status: "designed" | "implemented";
}

const DAILY = "0 11 * * *"; // 06:00 or 07:00 Toronto depending on daylight saving
const WEEKLY = "0 12 * * 1"; // Monday
const MONTHLY = "0 13 1 * *"; // First of the month

export const WORKFLOWS = [
  {
    key: "daily-uptime-check",
    name: "Check website uptime",
    cadence: "daily",
    cron: DAILY,
    agent: "devops",
    runner: "github_actions",
    description:
      "Requests every published site and the command centre; records status, response time and certificate expiry; alerts on failure. Minute-level monitoring is handled by an external uptime monitor.",
    requires: ["published_site"],
    maxRetries: 2,
    status: "designed",
  },
  {
    key: "daily-form-test",
    name: "Test quote request forms",
    cadence: "daily",
    cron: DAILY,
    agent: "qa",
    runner: "github_actions",
    description:
      "Submits a flagged test request through each site's quote form and confirms it arrives in the right business's pipeline. Test requests are flagged so that reports leave them out and they can be cleared afterwards.",
    requires: ["published_site"],
    maxRetries: 2,
    status: "designed",
  },
  {
    key: "daily-lead-monitor",
    name: "Monitor new leads",
    cadence: "daily",
    cron: DAILY,
    agent: "lead-management",
    runner: "claude_scheduled_task",
    description:
      "Lists leads still in New Lead after one business hour and notifies the assigned team member.",
    requires: ["crm"],
    maxRetries: 2,
    status: "designed",
  },
  {
    key: "daily-overdue-followups",
    name: "Check overdue follow-ups",
    cadence: "daily",
    cron: DAILY,
    agent: "lead-management",
    runner: "claude_scheduled_task",
    description:
      "Finds follow-ups past their due time, notifies the owner of each and drafts the next message for approval.",
    requires: ["crm"],
    maxRetries: 2,
    status: "designed",
  },
  {
    key: "daily-review-monitor",
    name: "Monitor new reviews",
    cadence: "daily",
    cron: DAILY,
    agent: "gbp",
    runner: "claude_scheduled_task",
    description:
      "Fetches new Google reviews, flags ratings of three stars or fewer and drafts replies for approval.",
    requires: ["google_business_profile"],
    maxRetries: 2,
    status: "designed",
  },
  {
    key: "daily-deployment-check",
    name: "Identify failed deployments",
    cadence: "daily",
    cron: DAILY,
    agent: "devops",
    runner: "github_actions",
    description:
      "Reviews the last day of deployments and CI runs and opens an issue for each failure.",
    requires: ["vercel"],
    maxRetries: 2,
    status: "designed",
  },
  {
    key: "daily-security-alerts",
    name: "Review critical security alerts",
    cadence: "daily",
    cron: DAILY,
    agent: "security",
    runner: "github_actions",
    description:
      "Checks dependency advisories and secret-scanning results; critical findings notify both partners.",
    requires: [],
    maxRetries: 2,
    status: "designed",
  },
  {
    key: "weekly-seo-audit",
    name: "Audit website SEO",
    cadence: "weekly",
    cron: WEEKLY,
    agent: "local-seo",
    runner: "claude_scheduled_task",
    description:
      "Crawls each site for metadata, structured data, internal links, broken links and indexability; updates the scorecard.",
    requires: ["published_site"],
    maxRetries: 1,
    status: "designed",
  },
  {
    key: "weekly-search-console-analysis",
    name: "Analyse Search Console performance",
    cadence: "weekly",
    cron: WEEKLY,
    agent: "local-seo",
    runner: "claude_scheduled_task",
    description:
      "Imports Search Console data, tracks target keywords and reports movement, new queries and indexing problems.",
    requires: ["google_search_console"],
    maxRetries: 1,
    status: "designed",
  },
  {
    key: "weekly-content-proposals",
    name: "Generate content proposals",
    cadence: "weekly",
    cron: WEEKLY,
    agent: "content",
    runner: "claude_scheduled_task",
    description:
      "Proposes articles and page improvements from keyword gaps and real completed jobs. Proposals wait for approval.",
    requires: ["published_site"],
    maxRetries: 1,
    status: "designed",
  },
  {
    key: "weekly-competitor-review",
    name: "Review competitor changes",
    cadence: "weekly",
    cron: WEEKLY,
    agent: "competitor-intel",
    runner: "claude_scheduled_task",
    description:
      "Re-reads tracked competitors' public websites and profiles and records changes in services, pricing signals and messaging.",
    requires: [],
    maxRetries: 1,
    status: "designed",
  },
  {
    key: "weekly-conversion-review",
    name: "Evaluate lead conversion rates",
    cadence: "weekly",
    cron: WEEKLY,
    agent: "lead-management",
    runner: "claude_scheduled_task",
    description:
      "Reports stage-to-stage conversion, response time and lost reasons for each business.",
    requires: ["crm"],
    maxRetries: 1,
    status: "designed",
  },
  {
    key: "weekly-technical-improvements",
    name: "Identify technical improvements",
    cadence: "weekly",
    cron: WEEKLY,
    agent: "website-dev",
    runner: "claude_scheduled_task",
    description:
      "Reviews performance measurements, error logs and dependency updates and files prioritised issues.",
    requires: ["published_site"],
    maxRetries: 1,
    status: "designed",
  },
  {
    key: "weekly-portfolio-report",
    name: "Consolidated portfolio report",
    cadence: "weekly",
    cron: "0 14 * * 1",
    agent: "orchestrator",
    runner: "claude_scheduled_task",
    description:
      "Combines the week's agent outputs into one report for both partners: leads, revenue, rankings, incidents and decisions needed.",
    requires: [],
    maxRetries: 1,
    status: "designed",
  },
  {
    key: "monthly-business-review",
    name: "Review individual business performance",
    cadence: "monthly",
    cron: MONTHLY,
    agent: "finance",
    runner: "claude_scheduled_task",
    description: "Summarises leads, win rate, revenue, expenses and margin for each business.",
    requires: ["crm", "finance_records"],
    maxRetries: 1,
    status: "designed",
  },
  {
    key: "monthly-acquisition-cost",
    name: "Calculate customer acquisition costs",
    cadence: "monthly",
    cron: MONTHLY,
    agent: "finance",
    runner: "claude_scheduled_task",
    description: "Divides marketing spend by won jobs for each business and lead source.",
    requires: ["crm", "finance_records"],
    maxRetries: 1,
    status: "designed",
  },
  {
    key: "monthly-service-area-profitability",
    name: "Identify profitable service areas",
    cadence: "monthly",
    cron: MONTHLY,
    agent: "finance",
    runner: "claude_scheduled_task",
    description: "Ranks service areas and services by revenue, margin and win rate.",
    requires: ["crm", "finance_records"],
    maxRetries: 1,
    status: "designed",
  },
  {
    key: "monthly-marketing-effectiveness",
    name: "Analyse marketing effectiveness",
    cadence: "monthly",
    cron: MONTHLY,
    agent: "finance",
    runner: "claude_scheduled_task",
    description: "Compares campaigns and channels by cost per lead, cost per job and return.",
    requires: ["crm", "finance_records"],
    maxRetries: 1,
    status: "designed",
  },
  {
    key: "monthly-infrastructure-costs",
    name: "Review infrastructure expenses",
    cadence: "monthly",
    cron: MONTHLY,
    agent: "finance",
    runner: "claude_scheduled_task",
    description:
      "Totals hosting, database, email, domain and AI usage costs and flags anything approaching a paid tier or limit.",
    requires: [],
    maxRetries: 1,
    status: "designed",
  },
  {
    key: "monthly-expansion-opportunities",
    name: "Recommend expansion opportunities",
    cadence: "monthly",
    cron: "0 15 1 * *",
    agent: "orchestrator",
    runner: "claude_scheduled_task",
    description:
      "Uses demand, competition and profitability data to recommend new services or areas where the partners have real capacity.",
    requires: ["crm", "finance_records"],
    maxRetries: 1,
    status: "designed",
  },
  {
    key: "monthly-security-access-audit",
    name: "Audit security and access permissions",
    cadence: "monthly",
    cron: MONTHLY,
    agent: "security",
    runner: "claude_scheduled_task",
    description:
      "Reviews memberships, unused accounts, MFA status, secrets age and audit-log anomalies; reports to both partners.",
    requires: [],
    maxRetries: 1,
    status: "designed",
  },
] as const satisfies readonly WorkflowDefinition[];

export type WorkflowKey = (typeof WORKFLOWS)[number]["key"];

/** Defaults for the automation control plane. Stored in `system_settings`. */
export const AUTOMATION_DEFAULTS = {
  /** Global pause switch. When true no workflow starts and no approved action executes. */
  paused: false,
  /** Hard ceiling on AI spend per day across all agents, in cents (CAD). */
  dailySpendLimitCents: 1000,
  /** Hard ceiling on AI spend per calendar month, in cents (CAD). */
  monthlySpendLimitCents: 15000,
  /** Approval requests expire after this many hours without a decision. */
  approvalExpiryHours: 168,
} as const;
