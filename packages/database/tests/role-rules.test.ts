import { describe, expect, it } from "vitest";
import {
  ADULT_AGE,
  STAFF_ROLES,
  ageInYears,
  assignableRolesFor,
  checkRoleCompatibility,
  isJunior,
  isStaffRole,
} from "../src/role-rules.js";

/**
 * Role combination rules: a person may hold several roles, but a junior
 * (under-18) member can never hold a position of authority.
 */
describe("role rules", () => {
  it("classifies staff and participant roles", () => {
    for (const role of STAFF_ROLES) expect(isStaffRole(role)).toBe(true);
    for (const role of ["player", "parent", "fan", "general_member"]) {
      expect(isStaffRole(role)).toBe(false);
    }
  });

  it("computes age across the birthday boundary", () => {
    const dob = new Date("2010-06-15T00:00:00Z");
    expect(ageInYears(dob, new Date("2028-06-14T00:00:00Z"))).toBe(17);
    expect(ageInYears(dob, new Date("2028-06-15T00:00:00Z"))).toBe(18);
    expect(isJunior(dob, new Date("2028-06-14T00:00:00Z"))).toBe(true);
    expect(isJunior(dob, new Date("2028-06-15T00:00:00Z"))).toBe(false);
  });

  it("treats a member with no date of birth as an adult", () => {
    expect(isJunior(null)).toBe(false);
  });

  it("allows an adult to combine any roles", () => {
    const result = checkRoleCompatibility({
      roles: ["coach", "player", "parent", "club_admin"],
      junior: false,
    });
    expect(result.ok).toBe(true);
    expect(result.conflicts).toEqual([]);
  });

  it("allows a junior to hold participant roles together", () => {
    const result = checkRoleCompatibility({ roles: ["player", "fan"], junior: true });
    expect(result.ok).toBe(true);
  });

  it("refuses every staff role for a junior", () => {
    const result = checkRoleCompatibility({ roles: ["player", "coach"], junior: true });
    expect(result.ok).toBe(false);
    expect(result.conflicts).toHaveLength(1);
    expect(result.conflicts[0]!.role).toBe("coach");
    expect(result.conflicts[0]!.reason).toBe("junior_cannot_hold_staff_role");
    expect(result.conflicts[0]!.message).toContain(String(ADULT_AGE));
  });

  it("reports every conflicting role, not just the first", () => {
    const result = checkRoleCompatibility({
      roles: ["coach", "club_admin", "player"],
      junior: true,
    });
    expect(result.conflicts.map((c) => c.role)).toEqual(["coach", "club_admin"]);
  });

  it("hides staff roles from a junior's picker", () => {
    const all = ["player", "parent", "coach", "club_admin", "fan"];
    expect(assignableRolesFor(true, all)).toEqual(["player", "parent", "fan"]);
    expect(assignableRolesFor(false, all)).toEqual(all);
  });
});
