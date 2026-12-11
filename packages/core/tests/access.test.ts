import { describe, expect, it } from "vitest";
import {
  PERMISSION_KEYS,
  ROLES,
  ROLE_DEFINITIONS,
  ROLE_PERMISSIONS,
  can,
  canManageRole,
  isPermission,
  roleAllowedAtScope,
  roleHasPermission,
  rolesWithPermission,
  type AccessContext,
} from "../src";

const A = "00000000-0000-0000-0000-00000000000a";
const B = "00000000-0000-0000-0000-00000000000b";

describe("role definitions", () => {
  it("defines the seven roles the partners asked for", () => {
    expect(ROLES).toEqual([
      "owner",
      "business_partner",
      "administrator",
      "developer",
      "marketing_manager",
      "business_operator",
      "read_only",
    ]);
  });

  it("limits owner and partner to portfolio scope and operator to a single business", () => {
    expect(roleAllowedAtScope("owner", "business")).toBe(false);
    expect(roleAllowedAtScope("business_partner", "business")).toBe(false);
    expect(roleAllowedAtScope("business_operator", "portfolio")).toBe(false);
    expect(roleAllowedAtScope("administrator", "portfolio")).toBe(true);
    expect(roleAllowedAtScope("administrator", "business")).toBe(true);
  });

  it("requires a second factor for the three most privileged roles", () => {
    const requiring = ROLES.filter((role) => ROLE_DEFINITIONS[role].requiresMfa);
    expect(requiring).toEqual(["owner", "business_partner", "administrator"]);
  });

  it("only lets a role manage strictly lower ranks, except owners", () => {
    expect(canManageRole("owner", "owner")).toBe(true);
    expect(canManageRole("business_partner", "owner")).toBe(false);
    expect(canManageRole("business_partner", "business_partner")).toBe(false);
    expect(canManageRole("administrator", "business_partner")).toBe(false);
    expect(canManageRole("administrator", "administrator")).toBe(false);
    expect(canManageRole("administrator", "developer")).toBe(true);
    expect(canManageRole("developer", "marketing_manager")).toBe(false);
  });
});

describe("permission matrix", () => {
  it("only references permissions that exist, without duplicates", () => {
    for (const role of ROLES) {
      const granted = ROLE_PERMISSIONS[role];
      expect(new Set(granted).size, role).toBe(granted.length);
      for (const permission of granted) expect(isPermission(permission), permission).toBe(true);
    }
  });

  it("gives owners and partners every permission", () => {
    expect([...ROLE_PERMISSIONS.owner].sort()).toEqual([...PERMISSION_KEYS].sort());
    expect([...ROLE_PERMISSIONS.business_partner].sort()).toEqual([...PERMISSION_KEYS].sort());
  });

  it("keeps launch approval, spending approval and system settings with the partners", () => {
    for (const permission of [
      "business.approve",
      "finance.approve_spend",
      "settings.manage",
    ] as const) {
      expect(rolesWithPermission(permission)).toEqual(["owner", "business_partner"]);
    }
  });

  it("keeps developers away from customer records and finances", () => {
    const forbidden = PERMISSION_KEYS.filter((permission) =>
      /^(lead|customer|estimate|job|finance|audit|user)\./.test(permission),
    );
    for (const permission of forbidden) {
      expect(roleHasPermission("developer", permission), permission).toBe(false);
    }
  });

  it("gives read-only users nothing but read permissions, and no customer or finance data", () => {
    for (const permission of ROLE_PERMISSIONS.read_only) expect(permission).toMatch(/\.read$/);
    for (const permission of [
      "lead.read",
      "customer.read",
      "finance.read",
      "audit.read",
    ] as const) {
      expect(roleHasPermission("read_only", permission)).toBe(false);
    }
  });

  it("lets operators work the CRM but not publish, deploy or administer", () => {
    expect(roleHasPermission("business_operator", "lead.manage")).toBe(true);
    expect(roleHasPermission("business_operator", "estimate.manage")).toBe(true);
    const forbidden = PERMISSION_KEYS.filter((permission) =>
      /(\.publish|\.deploy|^user\.|^settings\.|^agent\.manage|^automation\.(manage|pause))/.test(
        permission,
      ),
    );
    for (const permission of forbidden) {
      expect(roleHasPermission("business_operator", permission), permission).toBe(false);
    }
  });
});

describe("can()", () => {
  const ctx = (memberships: AccessContext["memberships"], mfaVerified = true): AccessContext => ({
    memberships,
    mfaVerified,
  });

  it("scopes a business membership to that business only", () => {
    const operator = ctx([{ role: "business_operator", businessId: A }]);
    expect(can(operator, A, "lead.manage")).toBe(true);
    expect(can(operator, B, "lead.manage")).toBe(false);
    expect(can(operator, null, "lead.manage")).toBe(false);
  });

  it("applies a portfolio-wide membership to every business", () => {
    const marketer = ctx([{ role: "marketing_manager", businessId: null }]);
    expect(can(marketer, A, "content.publish")).toBe(true);
    expect(can(marketer, B, "content.publish")).toBe(true);
    expect(can(marketer, null, "portfolio.read")).toBe(true);
    expect(can(marketer, A, "finance.read")).toBe(false);
  });

  it("never grants portfolio scope through a business membership", () => {
    const admin = ctx([{ role: "administrator", businessId: A }]);
    expect(can(admin, null, "portfolio.read")).toBe(false);
    expect(can(admin, null, "agent.manage")).toBe(false);
  });

  it("ignores MFA-required roles until the session has a second factor", () => {
    const memberships = [{ role: "owner" as const, businessId: null }];
    expect(can(ctx(memberships, false), A, "business.read")).toBe(false);
    expect(can(ctx(memberships, true), A, "business.read")).toBe(true);
    expect(can({ memberships, mfaVerified: false, mfaEnforced: false }, A, "business.read")).toBe(
      true,
    );
  });

  it("combines several memberships", () => {
    const mixed = ctx([
      { role: "business_operator", businessId: A },
      { role: "read_only", businessId: B },
    ]);
    expect(can(mixed, A, "lead.read")).toBe(true);
    expect(can(mixed, B, "lead.read")).toBe(false);
    expect(can(mixed, B, "website.read")).toBe(true);
  });
});
