import { describe, expect, it } from "vitest";
import {
  AGENTS,
  AGENT_KEYS,
  APPROVAL_ACTION_KEYS,
  APPROVAL_ACTION_TYPES,
  DASHBOARD_SECTIONS,
  SERVICE_CATALOG,
  WORKFLOWS,
  isPermission,
} from "../src";

describe("agents", () => {
  it("defines the eleven agent roles", () => {
    expect(AGENT_KEYS).toEqual([
      "orchestrator",
      "website-dev",
      "local-seo",
      "gbp",
      "content",
      "lead-management",
      "competitor-intel",
      "devops",
      "security",
      "qa",
      "finance",
    ]);
  });

  it("only grants permissions and approval types that exist", () => {
    for (const agent of AGENTS) {
      for (const permission of agent.permissions) expect(isPermission(permission)).toBe(true);
      for (const action of agent.proposes) expect(APPROVAL_ACTION_KEYS).toContain(action);
    }
  });

  // Safety invariant: an agent can prepare work, never release it or change who has access.
  it("never lets an agent publish, deploy, approve spending or administer access", () => {
    const forbidden =
      /(\.publish$|\.deploy$|\.approve|^user\.manage$|^settings\.manage$|^agent\.manage$|^automation\.(manage|pause)$|^lead\.transfer$|^integration\.manage$|^domain\.manage$|^finance\.manage$)/;
    for (const agent of AGENTS) {
      for (const permission of agent.permissions) {
        expect(forbidden.test(permission), `${agent.key} holds ${permission}`).toBe(false);
      }
    }
  });

  it("escalates to another agent or to the partners", () => {
    for (const agent of AGENTS) {
      expect([...AGENT_KEYS, "partners"]).toContain(agent.escalatesTo);
      expect(agent.escalatesTo).not.toBe(agent.key);
    }
  });
});

describe("workflows", () => {
  it("covers the daily, weekly and monthly schedules", () => {
    const count = (cadence: string) => WORKFLOWS.filter((w) => w.cadence === cadence).length;
    expect(count("daily")).toBe(7);
    expect(count("weekly")).toBe(7);
    expect(count("monthly")).toBe(7);
  });

  it("assigns every workflow to a known agent with a bounded retry count and a valid cron", () => {
    const keys = new Set<string>();
    for (const workflow of WORKFLOWS) {
      expect(AGENT_KEYS).toContain(workflow.agent);
      expect(workflow.maxRetries).toBeLessThanOrEqual(3);
      expect(workflow.cron.split(" ")).toHaveLength(5);
      expect(keys.has(workflow.key)).toBe(false);
      keys.add(workflow.key);
    }
  });

  it("gives every agent a daily run allowance that covers all of its workflows and their retries", () => {
    // The database counts every attempt against the agent's daily allowance. On a day when an
    // agent's daily, weekly and monthly workflows all fall together and each uses every retry, the
    // allowance must still be enough, or scheduled work is refused for a reason nobody intended.
    for (const agent of AGENTS) {
      const worstCase = WORKFLOWS.filter((workflow) => workflow.agent === agent.key).reduce(
        (attempts, workflow) => attempts + workflow.maxRetries + 1,
        0,
      );
      expect(
        agent.maxRunsPerDay,
        `${agent.key} can need ${worstCase} runs in a day`,
      ).toBeGreaterThanOrEqual(worstCase);
    }
  });
});

describe("approvals", () => {
  it("maps every action type to an existing permission", () => {
    for (const key of APPROVAL_ACTION_KEYS) {
      expect(isPermission(APPROVAL_ACTION_TYPES[key].requiredPermission)).toBe(true);
    }
  });

  it("covers every action the partners said needs human authorisation", () => {
    expect(APPROVAL_ACTION_KEYS).toEqual(
      expect.arrayContaining([
        "production_deploy",
        "gbp_profile_change",
        "content_publish",
        "customer_communication",
        "ad_spend",
        "purchase",
      ]),
    );
  });
});

describe("dashboard and catalogue", () => {
  it("has the seventeen dashboard sections with unique paths and valid permissions", () => {
    expect(DASHBOARD_SECTIONS).toHaveLength(17);
    expect(new Set(DASHBOARD_SECTIONS.map((section) => section.path)).size).toBe(17);
    for (const section of DASHBOARD_SECTIONS) expect(isPermission(section.permission)).toBe(true);
  });

  it("lists the ten demolition services with unique keys and slugs", () => {
    expect(SERVICE_CATALOG).toHaveLength(10);
    expect(new Set(SERVICE_CATALOG.map((service) => service.key)).size).toBe(10);
    expect(new Set(SERVICE_CATALOG.map((service) => service.slug)).size).toBe(10);
  });
});
