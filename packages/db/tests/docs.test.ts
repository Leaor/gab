import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { AGENTS, WORKFLOWS } from "@dbn/core";
import { describe, expect, it } from "vitest";
import { extractGeneratedSection, renderAutomationReference } from "../src/automation-doc";
import { REPO_ROOT } from "../src/index";

const normalise = (text: string) => text.replace(/\s+/g, " ").trim();

describe("project documentation", () => {
  it("AUTOMATIONS.md matches the agent and workflow registry", () => {
    const document = readFileSync(join(REPO_ROOT, "AUTOMATIONS.md"), "utf8");
    // Fix with: pnpm --filter @dbn/db run gen:docs
    expect(normalise(extractGeneratedSection(document))).toBe(
      normalise(renderAutomationReference()),
    );
  });

  it("has a prompt file for every registered agent, and no unregistered ones", () => {
    for (const agent of AGENTS) {
      const file = join(REPO_ROOT, ".claude", "agents", `${agent.key}.md`);
      expect(existsSync(file), `${agent.key} has no .claude/agents/${agent.key}.md`).toBe(true);
      const prompt = readFileSync(file, "utf8");
      expect(prompt, `${agent.key} prompt must name its key`).toContain(`name: ${agent.key}`);
    }
  });

  it("describes every workflow as switched off until it is implemented", () => {
    const document = readFileSync(join(REPO_ROOT, "AUTOMATIONS.md"), "utf8");
    for (const workflow of WORKFLOWS) {
      expect(document).toContain(`\`${workflow.key}\``);
    }
  });
});
