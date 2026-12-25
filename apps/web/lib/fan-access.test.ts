import { describe, expect, it } from "vitest";
import { isFanOnlyAccess, isFanOnlyMembership, isFanOnlyRoles } from "./fan-access";

describe("fan access policy", () => {
  it("keeps a fan-only membership on the public site", () => {
    expect(isFanOnlyAccess([{ membershipType: "fan", roles: ["fan"] }])).toBe(true);
    expect(isFanOnlyAccess([{ membershipType: "fan", roles: [] }])).toBe(true);
  });

  it("allows people who have a workspace role as well", () => {
    expect(isFanOnlyAccess([{ membershipType: "player", roles: ["player"] }])).toBe(false);
    expect(isFanOnlyAccess([{ membershipType: "fan", roles: ["fan", "player"] }])).toBe(false);
    expect(isFanOnlyAccess([
      { membershipType: "fan", roles: ["fan"] },
      { membershipType: "general", roles: ["general_member"] },
    ])).toBe(false);
  });

  it("does not classify an unresolved workspace as Fan", () => {
    expect(isFanOnlyMembership("fan", [])).toBe(true);
    expect(isFanOnlyMembership("general", ["fan"])).toBe(false);
    expect(isFanOnlyRoles([])).toBe(false);
    expect(isFanOnlyRoles(["fan"])).toBe(true);
    expect(isFanOnlyRoles(["fan", "player"])).toBe(false);
  });
});
