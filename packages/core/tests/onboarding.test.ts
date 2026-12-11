import { describe, expect, it } from "vitest";
import { ONBOARDING_STEPS, evaluateOnboarding, type OnboardingData } from "../src";

const TODAY = "2026-12-11";

const complete: OnboardingData = {
  identity: {
    name: "Lakeshore Demolition",
    legalName: "Lakeshore Demolition Inc.",
    structure: "corporation",
    description:
      "Family-run crew based in Etobicoke that specialises in interior strip-outs for older semi-detached homes.",
  },
  contact: { phone: "416-555-0123", email: "office@lakeshoredemo.example" },
  location: {
    addressLine1: "100 Example Road",
    city: "Etobicoke",
    province: "ON",
    postalCode: "M8V 1A1",
    country: "CA",
    locationType: "service_area",
    attestedGenuineLocation: true,
  },
  service_areas: [
    { name: "Etobicoke", isPrimary: true },
    { name: "Mississauga", isPrimary: false },
  ],
  services: ["interior_demolition", "kitchen_demolition"],
  hours: [0, 1, 2, 3, 4, 5, 6].map((day) =>
    day === 0 ? { day, closed: true } : { day, closed: false, opens: "07:00", closes: "18:00" },
  ),
  insurance: {
    insurer: "Example Mutual",
    policyNumber: "GL-000000",
    coverageAmount: 5_000_000,
    expiryDate: "2027-06-30",
  },
  brand: { primaryColour: "#1F2937", logoAssetId: "asset-1" },
  domain: { hostname: "lakeshoredemo.example", ownershipConfirmed: true },
  photos: Array.from({ length: 6 }, (_, index) => ({ assetId: `p${index}`, ownWork: true })),
  google_business_profile: { status: "none" },
  social: [],
};

describe("evaluateOnboarding", () => {
  it("reports nothing started for an empty record", () => {
    const result = evaluateOnboarding({}, TODAY);
    expect(result.percentComplete).toBe(0);
    expect(result.readyForApproval).toBe(false);
    expect(result.steps.every((step) => step.status === "not_started")).toBe(true);
    const requiredCount = ONBOARDING_STEPS.filter((step) => !step.optional).length;
    expect(result.blockers).toHaveLength(requiredCount);
  });

  it("is ready for approval when every required step is valid", () => {
    const result = evaluateOnboarding(complete, TODAY);
    expect(result.blockers).toEqual([]);
    expect(result.percentComplete).toBe(100);
    expect(result.readyForApproval).toBe(true);
    expect(result.warnings).toEqual([]);
  });

  it("does not let optional steps block launch but warns about them", () => {
    const {
      photos: _photos,
      google_business_profile: _gbp,
      social: _social,
      ...required
    } = complete;
    const result = evaluateOnboarding(required, TODAY);
    expect(result.readyForApproval).toBe(true);
    expect(result.warnings.join(" ")).toMatch(/project photo/);
    expect(result.warnings.join(" ")).toMatch(/Google Business Profile/);
  });

  it("blocks launch until a partner attests the location is genuine", () => {
    const result = evaluateOnboarding(
      {
        ...complete,
        location: { ...(complete.location as object), attestedGenuineLocation: false },
      },
      TODAY,
    );
    expect(result.readyForApproval).toBe(false);
    const step = result.steps.find((candidate) => candidate.key === "location");
    expect(step?.status).toBe("incomplete");
    expect(step?.issues.join(" ")).toMatch(/genuine operating location/);
  });

  it("blocks launch on expired insurance", () => {
    const result = evaluateOnboarding(
      { ...complete, insurance: { ...(complete.insurance as object), expiryDate: "2026-01-01" } },
      TODAY,
    );
    expect(result.readyForApproval).toBe(false);
    expect(result.blockers).toContain("The insurance policy has expired.");
    expect(result.percentComplete).toBeLessThan(100);
  });

  it("rejects services outside the catalogue and photos that are not the business's own work", () => {
    const badServices = evaluateOnboarding({ ...complete, services: ["pool_installation"] }, TODAY);
    expect(badServices.readyForApproval).toBe(false);

    const borrowed = evaluateOnboarding(
      { ...complete, photos: [{ assetId: "x", ownWork: false }] },
      TODAY,
    );
    expect(borrowed.steps.find((step) => step.key === "photos")?.status).toBe("incomplete");
  });

  it("names the missing fields", () => {
    const result = evaluateOnboarding({ contact: { phone: "123", email: "nope" } }, TODAY);
    const step = result.steps.find((candidate) => candidate.key === "contact");
    expect(step?.status).toBe("incomplete");
    expect(step?.issues.some((issue) => issue.startsWith("phone:"))).toBe(true);
    expect(step?.issues.some((issue) => issue.startsWith("email:"))).toBe(true);
  });
});
