import { describe, expect, it } from "vitest";
import {
  MEMBER_TYPES,
  PROTECTED_ROLES,
  availableActions,
  canApprove,
  canCreate,
  canManageRoles,
  canSuspend,
  errorMessage,
  formatDateOrDash,
  memberName,
  paginationLabel,
  roleLabel,
  statusLabel,
  statusTone,
  typeLabel,
} from "./member-ui";

describe("presentation helpers", () => {
  it("maps statuses to the established badge tones", () => {
    expect(statusTone("active")).toBe("mint");
    expect(statusTone("pending")).toBe("warning");
    expect(statusTone("suspended")).toBe("danger");
    expect(statusTone("rejected")).toBe("slate");
  });

  it("produces readable labels", () => {
    expect(statusLabel("pending")).toBe("Pending");
    expect(typeLabel("player")).toBe("Player");
    expect(typeLabel(null)).toBe("—");
    expect(roleLabel("team_manager")).toBe("Team Manager");
    expect(roleLabel("custom_role")).toBe("Custom Role");
  });

  it("uses display name, then full name, then email", () => {
    expect(
      memberName({ user: { displayName: "Sam", firstName: "S", lastName: "L", email: "a@b.co" } }),
    ).toBe("Sam");
    expect(memberName({ user: { displayName: null, firstName: "Sam", lastName: "Lee", email: "a@b.co" } })).toBe("Sam Lee");
    expect(memberName({ user: { displayName: null, firstName: null, lastName: null, email: "a@b.co" } })).toBe("a@b.co");
    expect(memberName({})).toBe("Unknown member");
  });

  it("formats dates and handles missing values honestly", () => {
    expect(formatDateOrDash("2026-03-05T12:00:00Z")).toMatch(/5 Mar 2026/);
    expect(formatDateOrDash(null)).toBe("—");
    expect(formatDateOrDash("not-a-date")).toBe("—");
  });

  it("keeps the type list aligned with the API contract", () => {
    expect(MEMBER_TYPES).toEqual(["player", "parent", "staff", "fan", "general"]);
  });
});

describe("permission-based UI gating", () => {
  it("reads the five member capabilities", () => {
    const permissions = ["members.view", "members.create", "members.approve", "members.suspend", "roles.manage"];
    expect(canCreate(permissions)).toBe(true);
    expect(canApprove(permissions)).toBe(true);
    expect(canSuspend(permissions)).toBe(true);
    expect(canManageRoles(permissions)).toBe(true);
    expect(canCreate([])).toBe(false);
    expect(canApprove([])).toBe(false);
    expect(canSuspend([])).toBe(false);
    expect(canManageRoles([])).toBe(false);
  });

  it("offers only legal transitions, gated by permission", () => {
    const all = ["members.approve", "members.suspend"];
    expect(availableActions("pending", all)).toEqual(["approve"]);
    expect(availableActions("active", all)).toEqual(["suspend"]);
    expect(availableActions("suspended", all)).toEqual(["reinstate"]);
    expect(availableActions("pending", [])).toEqual([]);
    expect(availableActions("active", ["members.approve"])).toEqual([]);
  });

  it("marks club_owner as protected", () => {
    expect(PROTECTED_ROLES).toEqual(["club_owner"]);
  });
});

describe("messages and pagination", () => {
  it("maps API error codes to safe, actionable copy", () => {
    expect(errorMessage("user_not_found", "fallback")).toContain("register");
    expect(errorMessage("duplicate_membership", "fallback")).toContain("already");
    expect(errorMessage("protected_role", "fallback")).toContain("Club Owner");
    expect(errorMessage("invalid_request", "fallback")).toContain("fields");
    expect(errorMessage("some_new_code", "fallback")).toBe("fallback");
  });

  it("never claims results when there are none", () => {
    expect(paginationLabel(1, 1, 0)).toBe("0 members");
    expect(paginationLabel(2, 5, 92)).toContain("Page 2 of 5");
    expect(paginationLabel(2, 5, 92)).toContain("92 members");
  });
});
