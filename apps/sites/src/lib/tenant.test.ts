import { describe, expect, it } from "vitest";
import { getSite, resolveHostname } from "./tenant";

describe("resolveHostname", () => {
  describe("production hosts", () => {
    it("returns a plain production hostname unchanged", () => {
      expect(resolveHostname("example-demolition.ca")).toBe("example-demolition.ca");
      expect(resolveHostname("quotes.example-demolition.ca")).toBe("quotes.example-demolition.ca");
    });

    it("lower-cases the hostname", () => {
      expect(resolveHostname("Example-Demolition.CA")).toBe("example-demolition.ca");
    });

    it("drops a leading www.", () => {
      expect(resolveHostname("www.example-demolition.ca")).toBe("example-demolition.ca");
      expect(resolveHostname("WWW.Example-Demolition.ca")).toBe("example-demolition.ca");
    });

    it("drops only the first www. label", () => {
      expect(resolveHostname("www.www.example.ca")).toBe("www.example.ca");
      expect(resolveHostname("wwwexample.ca")).toBe("wwwexample.ca");
    });

    it("drops a port", () => {
      expect(resolveHostname("example-demolition.ca:443")).toBe("example-demolition.ca");
      expect(resolveHostname("www.example-demolition.ca:8080")).toBe("example-demolition.ca");
    });

    it("drops a trailing dot and surrounding whitespace", () => {
      expect(resolveHostname("example-demolition.ca.")).toBe("example-demolition.ca");
      expect(resolveHostname("  example-demolition.ca  ")).toBe("example-demolition.ca");
    });
  });

  describe("the development override", () => {
    it("is ignored for a production host", () => {
      expect(resolveHostname("example-demolition.ca", "other-business.ca")).toBe(
        "example-demolition.ca",
      );
      expect(resolveHostname("www.example-demolition.ca:443", "other-business.ca")).toBe(
        "example-demolition.ca",
      );
    });

    it("is ignored for a preview deployment host", () => {
      expect(resolveHostname("sites-git-main-team.vercel.app", "other-business.ca")).toBe(
        "sites-git-main-team.vercel.app",
      );
    });

    it("is ignored for hosts that merely look local", () => {
      // "localhost" as a label inside a public name, or as a prefix, is not a local hostname.
      expect(resolveHostname("localhost.example.ca", "other-business.ca")).toBe(
        "localhost.example.ca",
      );
      expect(resolveHostname("mylocalhost", "other-business.ca")).toBe("mylocalhost");
      expect(resolveHostname("notlocal.example", "other-business.ca")).toBe("notlocal.example");
    });

    it("is ignored for loopback IP addresses, which @dbn/core does not treat as local", () => {
      expect(resolveHostname("127.0.0.1:3001", "example-demolition.ca")).toBe("127.0.0.1");
    });

    it("replaces localhost, with or without a port", () => {
      expect(resolveHostname("localhost", "example-demolition.ca")).toBe("example-demolition.ca");
      expect(resolveHostname("localhost:3001", "example-demolition.ca")).toBe(
        "example-demolition.ca",
      );
      expect(resolveHostname("LOCALHOST:3001", "example-demolition.ca")).toBe(
        "example-demolition.ca",
      );
    });

    it("replaces *.localhost and *.local hosts", () => {
      expect(resolveHostname("tenant.localhost:3001", "example-demolition.ca")).toBe(
        "example-demolition.ca",
      );
      expect(resolveHostname("workstation.local:3001", "example-demolition.ca")).toBe(
        "example-demolition.ca",
      );
    });

    it("is normalised like any other hostname", () => {
      expect(resolveHostname("localhost:3001", "WWW.Example-Demolition.CA:443")).toBe(
        "example-demolition.ca",
      );
      expect(resolveHostname("localhost:3001", " example-demolition.ca. ")).toBe(
        "example-demolition.ca",
      );
    });

    it("may itself be a local hostname", () => {
      expect(resolveHostname("localhost:3001", "demo.localhost")).toBe("demo.localhost");
    });
  });

  describe("localhost without a usable override", () => {
    it("returns the local hostname itself when no override is given", () => {
      expect(resolveHostname("localhost")).toBe("localhost");
      expect(resolveHostname("localhost:3001")).toBe("localhost");
      expect(resolveHostname("localhost:3001", undefined)).toBe("localhost");
      expect(resolveHostname("localhost:3001", null)).toBe("localhost");
      expect(resolveHostname("tenant.localhost:3001")).toBe("tenant.localhost");
    });

    it("ignores a blank override", () => {
      expect(resolveHostname("localhost:3001", "")).toBe("localhost");
      expect(resolveHostname("localhost:3001", "   ")).toBe("localhost");
    });

    it("ignores an override that is not a hostname", () => {
      expect(resolveHostname("localhost:3001", "https://example-demolition.ca")).toBe("localhost");
      expect(resolveHostname("localhost:3001", "example demolition")).toBe("localhost");
      expect(resolveHostname("localhost:3001", "example_demolition.ca")).toBe("localhost");
    });
  });

  describe("invalid hosts", () => {
    it("returns null when the header is missing or blank", () => {
      expect(resolveHostname(null)).toBeNull();
      expect(resolveHostname(undefined)).toBeNull();
      expect(resolveHostname("")).toBeNull();
      expect(resolveHostname("   ")).toBeNull();
    });

    it("returns null for values that are not hostnames", () => {
      expect(resolveHostname("https://example.ca")).toBeNull();
      expect(resolveHostname("example.ca/path")).toBeNull();
      expect(resolveHostname("example .ca")).toBeNull();
      expect(resolveHostname("exa_mple.ca")).toBeNull();
      expect(resolveHostname("-example.ca")).toBeNull();
      expect(resolveHostname("example-.ca")).toBeNull();
      expect(resolveHostname("example..ca")).toBeNull();
      expect(resolveHostname(".example.ca")).toBeNull();
      expect(resolveHostname("example.ca, other.ca")).toBeNull();
      expect(resolveHostname("user@example.ca")).toBeNull();
    });

    it("returns null for IPv6 literals", () => {
      expect(resolveHostname("[::1]:3001")).toBeNull();
      expect(resolveHostname("[::1]")).toBeNull();
    });

    it("returns null for a hostname longer than DNS allows", () => {
      const label = "a".repeat(60);
      expect(resolveHostname(`${[label, label, label, label, label].join(".")}.ca`)).toBeNull();
      expect(resolveHostname(`${"a".repeat(64)}.ca`)).toBeNull();
    });

    it("does not fall back to the override when the request host is invalid", () => {
      expect(resolveHostname(null, "example-demolition.ca")).toBeNull();
      expect(resolveHostname("", "example-demolition.ca")).toBeNull();
      expect(resolveHostname("not a host", "example-demolition.ca")).toBeNull();
      expect(resolveHostname("[::1]:3001", "example-demolition.ca")).toBeNull();
    });
  });
});

describe("getSite", () => {
  it("returns null, without calling anything, when Supabase is not configured", async () => {
    // The test environment sets no Supabase variables.
    expect(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").toBe("");
    await expect(getSite("example-demolition.ca")).resolves.toBeNull();
  });
});
