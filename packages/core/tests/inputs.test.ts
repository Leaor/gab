import { describe, expect, it } from "vitest";
import {
  HONEYPOT_FIELD,
  formatPhone,
  isHoneypotTriggered,
  isLocalHostname,
  isValidPostalCode,
  normalizeHostname,
  normalizePhone,
  normalizePostalCode,
  quoteRequestSchema,
} from "../src";

describe("normalizeHostname", () => {
  it.each([
    ["Example.com", "example.com"],
    ["www.example.com", "example.com"],
    ["example.com:3000", "example.com"],
    ["EXAMPLE.COM.", "example.com"],
    ["  shop.example.co.uk ", "shop.example.co.uk"],
    ["acme.localhost:3001", "acme.localhost"],
  ])("normalises %s", (input, expected) => {
    expect(normalizeHostname(input)).toBe(expected);
  });

  it.each(["", null, undefined, "exa mple.com", "-bad.com", "bad-.com", "a..b", "[::1]:3000"])(
    "rejects %s",
    (input) => {
      expect(normalizeHostname(input)).toBeNull();
    },
  );

  it("recognises development hosts", () => {
    expect(isLocalHostname("localhost")).toBe(true);
    expect(isLocalHostname("acme.localhost")).toBe(true);
    expect(isLocalHostname("example.com")).toBe(false);
  });
});

describe("phone and postal code", () => {
  it("normalises North American numbers to E.164", () => {
    expect(normalizePhone("(416) 555-0123")).toBe("+14165550123");
    expect(normalizePhone("1-416-555-0123")).toBe("+14165550123");
    expect(normalizePhone("+1 416.555.0123")).toBe("+14165550123");
    expect(formatPhone("+14165550123")).toBe("(416) 555-0123");
  });

  it("rejects numbers that cannot be dialled", () => {
    expect(normalizePhone("555-0123")).toBeNull();
    expect(normalizePhone("016-555-0123")).toBeNull();
    expect(normalizePhone("416-155-0123")).toBeNull();
    expect(normalizePhone("")).toBeNull();
  });

  it("validates and formats Canadian postal codes", () => {
    expect(isValidPostalCode("M5V 2T6")).toBe(true);
    expect(isValidPostalCode("m5v2t6")).toBe(true);
    expect(isValidPostalCode("D5V 2T6")).toBe(false);
    expect(isValidPostalCode("12345")).toBe(false);
    expect(isValidPostalCode("12345", "US")).toBe(true);
    expect(normalizePostalCode("m5v2t6")).toBe("M5V 2T6");
  });
});

describe("quote request", () => {
  const base = {
    name: "Jordan Lee",
    phone: "416-555-0123",
    description: "Detached garage, roughly 20 by 20 feet, needs to come down.",
    consentToContact: true,
  };

  it("accepts a minimal valid request and normalises it", () => {
    const parsed = quoteRequestSchema.parse({ ...base, email: "Jordan@Example.com" });
    expect(parsed.phone).toBe("+14165550123");
    expect(parsed.email).toBe("jordan@example.com");
    expect(parsed.marketingConsent).toBe(false);
    expect(parsed.attachments).toEqual([]);
  });

  it("needs a phone number or an email address", () => {
    const result = quoteRequestSchema.safeParse({ ...base, phone: "" });
    expect(result.success).toBe(false);
    expect(
      quoteRequestSchema.safeParse({ ...base, phone: "", email: "j@example.com" }).success,
    ).toBe(true);
  });

  it("needs consent to be contacted and never assumes marketing consent", () => {
    expect(quoteRequestSchema.safeParse({ ...base, consentToContact: false }).success).toBe(false);
    expect(quoteRequestSchema.parse(base).marketingConsent).toBe(false);
  });

  it("rejects unknown services, bad phone numbers and oversized uploads", () => {
    expect(quoteRequestSchema.safeParse({ ...base, serviceKey: "pool_install" }).success).toBe(
      false,
    );
    expect(quoteRequestSchema.safeParse({ ...base, phone: "12345" }).success).toBe(false);
    const big = {
      path: "a/b.jpg",
      name: "b.jpg",
      mimeType: "image/jpeg",
      sizeBytes: 11 * 1024 * 1024,
    };
    expect(quoteRequestSchema.safeParse({ ...base, attachments: [big] }).success).toBe(false);
    expect(
      quoteRequestSchema.safeParse({
        ...base,
        attachments: [{ ...big, sizeBytes: 1024, mimeType: "application/pdf" }],
      }).success,
    ).toBe(false);
  });

  it("detects the honeypot field", () => {
    expect(isHoneypotTriggered({ [HONEYPOT_FIELD]: "http://spam.example" })).toBe(true);
    expect(isHoneypotTriggered({ [HONEYPOT_FIELD]: "" })).toBe(false);
    expect(isHoneypotTriggered({})).toBe(false);
  });
});
