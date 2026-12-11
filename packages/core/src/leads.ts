import { z } from "zod";
import { normalizePhone } from "./contact";
import { SERVICE_KEYS } from "./services";

/**
 * Public quote-request form. Validated in the website's server route before the
 * request is handed to the database function `submit_quote_request`.
 */
export const QUOTE_TIMELINES = [
  "asap",
  "within_2_weeks",
  "within_1_month",
  "within_3_months",
  "planning",
] as const;

export const MAX_QUOTE_ATTACHMENTS = 8;
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
export const ALLOWED_ATTACHMENT_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
] as const;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => (value ? value : undefined));

export const quoteRequestSchema = z
  .object({
    name: z.string().trim().min(2, "Enter your name.").max(120),
    email: z
      .union([z.email(), z.literal("")])
      .optional()
      .transform((value) => (value ? value.toLowerCase() : undefined)),
    phone: z
      .string()
      .trim()
      .optional()
      .transform((value) => (value ? value : undefined))
      .refine((value) => value === undefined || normalizePhone(value) !== null, {
        message: "Enter a valid 10-digit phone number.",
      })
      .transform((value) => (value ? (normalizePhone(value) ?? undefined) : undefined)),
    serviceKey: z.enum(SERVICE_KEYS as [string, ...string[]]).optional(),
    propertyType: z.enum(["residential", "commercial", "other"]).optional(),
    addressLine1: optionalText(200),
    city: optionalText(100),
    postalCode: optionalText(12),
    description: z.string().trim().min(10, "Tell us a little about the project.").max(5000),
    timeline: z.enum(QUOTE_TIMELINES).optional(),
    preferredContact: z.enum(["phone", "email", "text"]).optional(),
    /** Consent to be contacted about this request. Required. */
    consentToContact: z.literal(true, {
      error: "We need your permission to contact you about this request.",
    }),
    /** Separate, optional consent to marketing messages (CASL). Never pre-ticked. */
    marketingConsent: z.boolean().default(false),
    attachments: z
      .array(
        z.object({
          path: z.string().min(1).max(500),
          name: z.string().min(1).max(200),
          mimeType: z.enum(ALLOWED_ATTACHMENT_TYPES),
          sizeBytes: z.number().int().positive().max(MAX_ATTACHMENT_BYTES),
        }),
      )
      .max(MAX_QUOTE_ATTACHMENTS)
      .default([]),
    attribution: z
      .object({
        landingPage: optionalText(500),
        referrer: optionalText(500),
        utmSource: optionalText(100),
        utmMedium: optionalText(100),
        utmCampaign: optionalText(100),
        gclid: optionalText(200),
      })
      .prefault({}),
  })
  .refine((value) => value.email !== undefined || value.phone !== undefined, {
    path: ["phone"],
    message: "Provide a phone number or an email address.",
  });

export type QuoteRequest = z.infer<typeof quoteRequestSchema>;

/**
 * Name of the hidden form field that real visitors leave empty. A filled value
 * means the submission is automated and it is discarded without an error.
 */
export const HONEYPOT_FIELD = "company_website";

export function isHoneypotTriggered(form: Record<string, unknown>): boolean {
  const value = form[HONEYPOT_FIELD];
  return typeof value === "string" && value.trim().length > 0;
}
