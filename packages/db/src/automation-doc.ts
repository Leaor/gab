import {
  AGENTS,
  APPROVAL_ACTION_TYPES,
  AUTOMATION_DEFAULTS,
  WORKFLOWS,
  type WorkflowCadence,
} from "@dbn/core";

export const DOC_START = "<!-- generated:registry:start -->";
export const DOC_END = "<!-- generated:registry:end -->";

const RUNNER_LABELS = {
  github_actions: "GitHub Actions",
  claude_scheduled_task: "Claude scheduled task",
} as const;

const CADENCE_TITLES: Record<WorkflowCadence, string> = {
  daily: "Daily",
  weekly: "Weekly",
  monthly: "Monthly",
};

function dollars(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

/**
 * The part of AUTOMATIONS.md that restates the registry in `@dbn/core`.
 * Regenerate with `pnpm --filter @dbn/db run gen:docs`; a test fails when the
 * file and the registry disagree.
 */
export function renderAutomationReference(): string {
  const lines: string[] = [];

  lines.push("### Agents", "");
  for (const agent of AGENTS) {
    const proposes =
      agent.proposes.length === 0
        ? "nothing (reports and tasks only)"
        : agent.proposes.map((key) => APPROVAL_ACTION_TYPES[key].label).join("; ");
    lines.push(
      `#### ${agent.name}`,
      "",
      `Key \`${agent.key}\`. Prompt: \`.claude/agents/${agent.key}.md\`.`,
      "",
      agent.mission,
      "",
      `- **May read or change:** ${agent.permissions.map((p) => `\`${p}\``).join(", ")}`,
      `- **Prepares for approval:** ${proposes}`,
      `- **Escalates to:** ${agent.escalatesTo}`,
      `- **Daily run allowance:** ${agent.maxRunsPerDay}`,
      "",
    );
  }

  lines.push("### Workflows", "");
  for (const cadence of ["daily", "weekly", "monthly"] as const) {
    lines.push(`#### ${CADENCE_TITLES[cadence]}`, "");
    for (const workflow of WORKFLOWS.filter((w) => w.cadence === cadence)) {
      const needs = workflow.requires.length === 0 ? "nothing" : workflow.requires.join(", ");
      lines.push(
        `- **${workflow.name}** (\`${workflow.key}\`). ${workflow.description}`,
        `  Agent: \`${workflow.agent}\`. Runs on: ${RUNNER_LABELS[workflow.runner]}. Schedule (UTC): \`${workflow.cron}\`. Needs: ${needs}. Retries: ${workflow.maxRetries}. Status: ${workflow.status}.`,
      );
    }
    lines.push("");
  }

  lines.push("### Actions that need approval", "");
  for (const [key, action] of Object.entries(APPROVAL_ACTION_TYPES)) {
    lines.push(
      `- **${action.label}** (\`${key}\`, ${action.risk} risk). ${action.description} Approver needs \`${action.requiredPermission}\`.`,
    );
  }
  lines.push("");

  lines.push(
    "### Default limits",
    "",
    `- AI spend per day: ${dollars(AUTOMATION_DEFAULTS.dailySpendLimitCents)} CAD`,
    `- AI spend per month: ${dollars(AUTOMATION_DEFAULTS.monthlySpendLimitCents)} CAD`,
    `- Approval requests expire after: ${AUTOMATION_DEFAULTS.approvalExpiryHours} hours`,
    `- Automation starts: ${AUTOMATION_DEFAULTS.paused ? "paused" : "not paused, with every workflow individually switched off"}`,
  );

  return lines.join("\n");
}

function sectionBounds(document: string): { start: number; end: number } {
  const start = document.indexOf(DOC_START);
  const end = document.indexOf(DOC_END);
  if (start === -1 || end === -1 || end < start) {
    throw new Error(`Markers ${DOC_START} and ${DOC_END} not found in the document`);
  }
  return { start: start + DOC_START.length, end };
}

/** Replaces the generated section of a document, leaving the rest untouched. */
export function replaceGeneratedSection(document: string, generated: string): string {
  const { start, end } = sectionBounds(document);
  return `${document.slice(0, start)}\n\n${generated}\n\n${document.slice(end)}`;
}

/** The generated section as it currently appears in a document. */
export function extractGeneratedSection(document: string): string {
  const { start, end } = sectionBounds(document);
  return document.slice(start, end).trim();
}
