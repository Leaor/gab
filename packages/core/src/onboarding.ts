import { z } from "zod";
import { isValidPostalCode, normalizePhone } from "./contact";
import { normalizeHostname } from "./hostname";
import { SERVICE_KEYS } from "./services";

/**
 * Onboarding for a new business. Each step has a schema; `evaluateOnboarding`
 * reports what is complete, what is missing and whether the business can be
 * submitted for launch approval. Launch always needs a human decision.
 */

const phone = z
  .string()
  .refine((value) => normalizePhone(value) !== null, "Enter a valid 10-digit phone number.");

const hexColour = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a 6-digit hex colour, e.g. #1F2937.");

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24-hour HH:MM.");

export const identitySchema = z.object({
  name: z.string().trim().min(2).max(120),
  legalName: z.string().trim().min(2).max(200),
  structure: z.enum(["sole_proprietorship", "partnership", "corporation"]),
  businessNumber: z.string().trim().max(40).optional(),
  yearEstablished: z.number().int().min(1900).max(2100).optional(),
  /** What is true of this business and not the others. Feeds original website content. */
  description: z.string().trim().min(80, "Describe the business in at least 80 characters."),
});

export const contactSchema = z.object({
  phone,
  email: z.email(),
});

export const locationSchema = z
  .object({
    addressLine1: z.string().trim().min(3),
    addressLine2: z.string().trim().optional(),
    city: z.string().trim().min(2),
    province: z.string().trim().min(2).max(3),
    postalCode: z.string().trim(),
    country: z.enum(["CA", "US"]).default("CA"),
    /**
     * storefront: customers visit this address. service_area: the business travels to
     * customers and the address is not shown publicly. hybrid: both.
     */
    locationType: z.enum(["storefront", "service_area", "hybrid"]),
    /**
     * A partner confirms this is the address the business really operates from.
     * Virtual offices, PO boxes and addresses of other businesses are not eligible.
     */
    attestedGenuineLocation: z.literal(true, {
      error: "A partner must confirm this is the genuine operating location.",
    }),
  })
  .refine((value) => isValidPostalCode(value.postalCode, value.country), {
    path: ["postalCode"],
    message: "Enter a valid postal code.",
  });

export const serviceAreasSchema = z
  .array(
    z.object({
      name: z.string().trim().min(2),
      isPrimary: z.boolean().default(false),
    }),
  )
  .min(1, "Add at least one service area the business genuinely serves.")
  .refine((areas) => areas.filter((area) => area.isPrimary).length <= 1, {
    message: "Only one service area can be primary.",
  });

export const servicesSchema = z
  .array(z.enum(SERVICE_KEYS as [string, ...string[]]))
  .min(1, "Select at least one service the business actually performs.");

export const hoursSchema = z
  .array(
    z
      .object({
        day: z.number().int().min(0).max(6),
        closed: z.boolean(),
        opens: time.optional(),
        closes: time.optional(),
      })
      .refine(
        (entry) => entry.closed || (entry.opens !== undefined && entry.closes !== undefined),
        {
          message: "Open days need opening and closing times.",
        },
      ),
  )
  .length(7, "Provide hours for all seven days.")
  .refine((days) => days.some((day) => !day.closed), {
    message: "The business must be open at least one day.",
  });

export const insuranceSchema = z.object({
  insurer: z.string().trim().min(2),
  policyNumber: z.string().trim().min(2),
  coverageAmount: z.number().positive(),
  expiryDate: z.iso.date(),
  wsibNumber: z.string().trim().optional(),
});

export const brandSchema = z.object({
  primaryColour: hexColour,
  accentColour: hexColour.optional(),
  headingFont: z.string().trim().optional(),
  bodyFont: z.string().trim().optional(),
  tagline: z.string().trim().max(140).optional(),
  logoAssetId: z.string().optional(),
});

export const photosSchema = z.array(
  z.object({
    assetId: z.string(),
    /** Photos must be of this business's own work. */
    ownWork: z.literal(true),
  }),
);

export const domainSchema = z.object({
  hostname: z
    .string()
    .refine((value) => normalizeHostname(value)?.includes(".") === true, "Enter a valid domain."),
  ownershipConfirmed: z.literal(true, { error: "Confirm the business controls this domain." }),
});

export const googleBusinessProfileSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("none") }),
  z.object({
    status: z.literal("existing"),
    profileUrl: z.url(),
    verified: z.boolean(),
  }),
]);

export const socialSchema = z.array(
  z.object({
    platform: z.enum(["facebook", "instagram", "linkedin", "youtube", "tiktok", "x", "other"]),
    url: z.url(),
  }),
);

export interface OnboardingStepDefinition {
  key: string;
  title: string;
  /** Optional steps never block launch approval. */
  optional: boolean;
  schema: z.ZodType;
  help: string;
}

export const ONBOARDING_STEPS = [
  {
    key: "identity",
    title: "Business identity",
    optional: false,
    schema: identitySchema,
    help: "Trading name, legal entity and what makes this business distinct.",
  },
  {
    key: "contact",
    title: "Phone and email",
    optional: false,
    schema: contactSchema,
    help: "The number and inbox customers will actually reach.",
  },
  {
    key: "location",
    title: "Operating location",
    optional: false,
    schema: locationSchema,
    help: "The real address the business operates from, confirmed by a partner.",
  },
  {
    key: "service_areas",
    title: "Service areas",
    optional: false,
    schema: serviceAreasSchema,
    help: "Cities and neighbourhoods the crew genuinely travels to.",
  },
  {
    key: "services",
    title: "Services offered",
    optional: false,
    schema: servicesSchema,
    help: "Only services this business performs. Each becomes a website page.",
  },
  {
    key: "hours",
    title: "Operating hours",
    optional: false,
    schema: hoursSchema,
    help: "Hours someone answers the phone.",
  },
  {
    key: "insurance",
    title: "Insurance",
    optional: false,
    schema: insuranceSchema,
    help: "Liability coverage in force. Expired policies block launch.",
  },
  {
    key: "brand",
    title: "Logo and brand identity",
    optional: false,
    schema: brandSchema,
    help: "Colours, type and logo that make the site its own.",
  },
  {
    key: "domain",
    title: "Domain",
    optional: false,
    schema: domainSchema,
    help: "The domain the website will live on.",
  },
  {
    key: "photos",
    title: "Project photographs",
    optional: true,
    schema: photosSchema,
    help: "Photos of this business's own jobs. Stock or borrowed photos are not allowed.",
  },
  {
    key: "google_business_profile",
    title: "Google Business Profile",
    optional: true,
    schema: googleBusinessProfileSchema,
    help: "Link the existing profile, or record that there is none yet.",
  },
  {
    key: "social",
    title: "Social media accounts",
    optional: true,
    schema: socialSchema,
    help: "Existing accounts only.",
  },
] as const satisfies readonly OnboardingStepDefinition[];

export type OnboardingStepKey = (typeof ONBOARDING_STEPS)[number]["key"];

export type OnboardingData = Partial<Record<OnboardingStepKey, unknown>>;

export type OnboardingStepStatus = "not_started" | "incomplete" | "complete";

export interface OnboardingStepResult {
  key: OnboardingStepKey;
  title: string;
  optional: boolean;
  status: OnboardingStepStatus;
  /** Human-readable problems, one per missing or invalid field. */
  issues: string[];
}

export interface OnboardingEvaluation {
  steps: OnboardingStepResult[];
  /** Share of required steps that are complete, 0–100. */
  percentComplete: number;
  /** All required steps are complete and nothing blocks launch. */
  readyForApproval: boolean;
  /** Reasons the business cannot be submitted for approval yet. */
  blockers: string[];
  /** Things worth fixing that do not block launch. */
  warnings: string[];
}

const RECOMMENDED_PHOTO_COUNT = 6;

function isEmpty(value: unknown): boolean {
  if (value === undefined || value === null) return true;
  if (Array.isArray(value)) return value.length === 0;
  if (typeof value === "object") return Object.keys(value).length === 0;
  return false;
}

function describeIssues(error: z.ZodError): string[] {
  return error.issues.map((issue) => {
    const path = issue.path.join(".");
    return path ? `${path}: ${issue.message}` : issue.message;
  });
}

/** Evaluates collected onboarding data. `today` is injectable for tests (YYYY-MM-DD). */
export function evaluateOnboarding(
  data: OnboardingData,
  today: string = new Date().toISOString().slice(0, 10),
): OnboardingEvaluation {
  const blockers: string[] = [];
  const warnings: string[] = [];

  const steps: OnboardingStepResult[] = ONBOARDING_STEPS.map((step) => {
    const value = data[step.key];
    const base = { key: step.key, title: step.title, optional: step.optional };

    if (isEmpty(value)) {
      // An empty optional list (no photos, no social accounts) is a valid answer only
      // once it has been given explicitly as an empty array.
      if (step.optional && Array.isArray(value)) {
        return { ...base, status: "complete", issues: [] };
      }
      return { ...base, status: "not_started", issues: [] };
    }

    const parsed = step.schema.safeParse(value);
    if (!parsed.success) {
      return { ...base, status: "incomplete", issues: describeIssues(parsed.error) };
    }
    return { ...base, status: "complete", issues: [] };
  });

  for (const step of steps) {
    if (step.optional || step.status === "complete") continue;
    blockers.push(
      step.status === "not_started"
        ? `${step.title} has not been started.`
        : `${step.title} is incomplete: ${step.issues.join("; ")}`,
    );
  }

  const insurance = insuranceSchema.safeParse(data.insurance);
  if (insurance.success && insurance.data.expiryDate < today) {
    blockers.push("The insurance policy has expired.");
    const step = steps.find((candidate) => candidate.key === "insurance");
    if (step) {
      step.status = "incomplete";
      step.issues.push("expiryDate: The policy has expired.");
    }
  }

  const photos = photosSchema.safeParse(data.photos);
  const photoCount = photos.success ? photos.data.length : 0;
  if (photoCount < RECOMMENDED_PHOTO_COUNT) {
    warnings.push(
      `Only ${photoCount} project photo(s) provided. ${RECOMMENDED_PHOTO_COUNT} or more make the website and profile more credible.`,
    );
  }

  const brand = brandSchema.safeParse(data.brand);
  if (brand.success && !brand.data.logoAssetId) {
    warnings.push("No logo uploaded. The website will use a text wordmark.");
  }

  if (isEmpty(data.google_business_profile)) {
    warnings.push("Google Business Profile status has not been recorded.");
  }

  const required = steps.filter((step) => !step.optional);
  const completeRequired = required.filter((step) => step.status === "complete").length;
  const percentComplete = Math.round((completeRequired / required.length) * 100);

  return {
    steps,
    percentComplete,
    readyForApproval: blockers.length === 0,
    blockers,
    warnings,
  };
}

/** Lifecycle of a business record. Only `active` businesses have public websites. */
export const BUSINESS_STATUSES = [
  "draft",
  "onboarding",
  "pending_approval",
  "active",
  "paused",
  "archived",
] as const;

export type BusinessStatus = (typeof BUSINESS_STATUSES)[number];
