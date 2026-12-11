import { describe, expect, it } from "vitest";
import {
  LEAD_STAGES,
  LEAD_STAGE_LABELS,
  allowedTransitions,
  canTransition,
  checkTransition,
} from "../src";

describe("lead pipeline", () => {
  it("has the nine stages in order", () => {
    expect(LEAD_STAGES.map((stage) => LEAD_STAGE_LABELS[stage])).toEqual([
      "New Lead",
      "Contacted",
      "Site Visit",
      "Estimate Sent",
      "Negotiation",
      "Won",
      "Scheduled",
      "Completed",
      "Lost",
    ]);
  });

  it("allows forward movement, including skipping stages", () => {
    expect(canTransition("new", "contacted")).toBe(true);
    expect(canTransition("new", "estimate_sent")).toBe(true);
    expect(canTransition("site_visit", "won")).toBe(true);
  });

  it("blocks backward movement except a revised estimate", () => {
    expect(canTransition("contacted", "new")).toBe(false);
    expect(canTransition("estimate_sent", "site_visit")).toBe(false);
    expect(canTransition("negotiation", "estimate_sent")).toBe(true);
  });

  it("requires a win before scheduling", () => {
    expect(canTransition("negotiation", "scheduled")).toBe(false);
    expect(canTransition("won", "scheduled")).toBe(true);
    expect(canTransition("scheduled", "completed")).toBe(true);
    expect(canTransition("won", "completed")).toBe(true);
  });

  it("lets anything but a completed job be marked lost, and lost leads be reopened", () => {
    for (const stage of LEAD_STAGES) {
      if (stage === "lost") continue;
      expect(canTransition(stage, "lost"), stage).toBe(stage !== "completed");
    }
    expect(allowedTransitions("lost")).toEqual(["contacted"]);
    expect(allowedTransitions("completed")).toEqual([]);
  });

  it("demands a reason when a lead is lost", () => {
    expect(checkTransition("contacted", "lost").ok).toBe(false);
    expect(checkTransition("contacted", "lost", { lostReason: "  " }).ok).toBe(false);
    expect(checkTransition("contacted", "lost", { lostReason: "Chose a cheaper quote" }).ok).toBe(
      true,
    );
  });

  it("explains rejected moves", () => {
    expect(checkTransition("new", "new").reason).toMatch(/already/);
    expect(checkTransition("completed", "new").reason).toMatch(/cannot move from Completed/);
  });
});
