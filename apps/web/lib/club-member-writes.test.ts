import { describe, expect, it } from "vitest";
import {
  MAX_REASON_LENGTH,
  MAX_ROLE_KEYS,
  PROTECTED_CLUB_ROLES,
  TRANSITION_FROM,
  canTransition,
  parseCreateMemberBody,
  parseRolesBody,
  parseSuspendBody,
  roleAssignmentGuard,
  transitionMessage,
} from "./club-member-writes";

function fields(result: ReturnType<typeof parseCreateMemberBody>): string[] {
  return result.ok ? [] : result.errors.map((e) => e.field);
}

describe("parseCreateMemberBody", () => {
  it("accepts an email and normalises it", () => {
    const result = parseCreateMemberBody({ email: "  Coach@Example.COM " });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.email).toBe("coach@example.com");
  });

  it("accepts an optional membership type", () => {
    const result = parseCreateMemberBody({ email: "a@b.co", membershipType: "player" });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.membershipType).toBe("player");
  });

  it("treats an empty membership type as omitted", () => {
    const result = parseCreateMemberBody({ email: "a@b.co", membershipType: "" });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.membershipType).toBeUndefined();
  });

  it("requires an email", () => {
    const result = parseCreateMemberBody({});
    expect(result.ok).toBe(false);
    expect(fields(result)).toContain("email");
  });

  it("rejects a malformed email", () => {
    const result = parseCreateMemberBody({ email: "not-an-email" });
    expect(result.ok).toBe(false);
    expect(fields(result)).toContain("email");
  });

  it("rejects a non-string email", () => {
    const result = parseCreateMemberBody({ email: 42 });
    expect(result.ok).toBe(false);
    expect(fields(result)).toContain("email");
  });

  it("rejects an unknown membership type", () => {
    const result = parseCreateMemberBody({ email: "a@b.co", membershipType: "captain" });
    expect(result.ok).toBe(false);
    expect(fields(result)).toContain("membershipType");
  });

  it("rejects a non-object body", () => {
    for (const body of [null, undefined, "string", 7, []]) {
      expect(parseCreateMemberBody(body).ok).toBe(false);
    }
  });

  // The tenant and all server-owned state must be rejected, not ignored.
  it.each([
    ["clubId", { email: "a@b.co", clubId: "other-club" }],
    ["status", { email: "a@b.co", status: "active" }],
    ["membershipStatus", { email: "a@b.co", membershipStatus: "active" }],
    ["membershipNumber", { email: "a@b.co", membershipNumber: "APEX-0001" }],
    ["userId", { email: "a@b.co", userId: "someone-else" }],
    ["joinedAt", { email: "a@b.co", joinedAt: "2024-01-01" }],
    ["approvedBy", { email: "a@b.co", approvedBy: "me" }],
    ["roles", { email: "a@b.co", roles: ["club_admin"] }],
    ["whatever", { email: "a@b.co", whatever: 1 }],
  ])("rejects the protected field %s with a reason", (field, body) => {
    const result = parseCreateMemberBody(body);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      const error = result.errors.find((e) => e.field === field);
      expect(error).toBeDefined();
      expect(error!.message.length).toBeGreaterThan(10);
    }
  });

  it("never returns the caller's own clubId", () => {
    const result = parseCreateMemberBody({ email: "a@b.co", clubId: "clip" });
    expect(result.ok).toBe(false);
  });
});

describe("parseSuspendBody", () => {
  it("allows an empty body", () => {
    expect(parseSuspendBody(null)).toEqual({ ok: true, value: {} });
    expect(parseSuspendBody(undefined)).toEqual({ ok: true, value: {} });
  });

  it("accepts a reason and trims it", () => {
    const result = parseSuspendBody({ reason: "  missed three payments  " });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.reason).toBe("missed three payments");
  });

  it("drops an empty reason", () => {
    const result = parseSuspendBody({ reason: "   " });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.reason).toBeUndefined();
  });

  it("strips control characters", () => {
    const result = parseSuspendBody({ reason: "bad\u0000act\u0007" });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.reason).toBe("bad act");
  });

  it(`rejects a reason longer than ${MAX_REASON_LENGTH} characters`, () => {
    const result = parseSuspendBody({ reason: "x".repeat(MAX_REASON_LENGTH + 1) });
    expect(result.ok).toBe(false);
  });

  it("accepts exactly the maximum length", () => {
    expect(parseSuspendBody({ reason: "x".repeat(MAX_REASON_LENGTH) }).ok).toBe(true);
  });

  it("rejects unknown fields", () => {
    const result = parseSuspendBody({ reason: "x", status: "active" });
    expect(result.ok).toBe(false);
  });

  it("rejects a non-string reason", () => {
    expect(parseSuspendBody({ reason: 3 }).ok).toBe(false);
  });
});

describe("parseRolesBody", () => {
  it("accepts a grant list", () => {
    const result = parseRolesBody({ grant: ["coach"] });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value).toEqual({ grant: ["coach"], revoke: [] });
  });

  it("accepts a revoke list", () => {
    const result = parseRolesBody({ revoke: ["team_manager"] });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value).toEqual({ grant: [], revoke: ["team_manager"] });
  });

  it("deduplicates keys", () => {
    const result = parseRolesBody({ grant: ["coach", "coach"] });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.grant).toEqual(["coach"]);
  });

  it("requires at least one role", () => {
    expect(parseRolesBody({}).ok).toBe(false);
    expect(parseRolesBody({ grant: [], revoke: [] }).ok).toBe(false);
  });

  it("rejects the same role in grant and revoke", () => {
    expect(parseRolesBody({ grant: ["coach"], revoke: ["coach"] }).ok).toBe(false);
  });

  it("rejects malformed keys", () => {
    for (const key of ["Coach", "club admin", "../../etc/passwd", "", "9lives", "a"]) {
      expect(parseRolesBody({ grant: [key] }).ok).toBe(false);
    }
  });

  it("rejects non-array and non-string entries", () => {
    expect(parseRolesBody({ grant: "coach" }).ok).toBe(false);
    expect(parseRolesBody({ grant: [7] }).ok).toBe(false);
    expect(parseRolesBody({ grant: [null] }).ok).toBe(false);
  });

  it("caps the list size", () => {
    const many = Array.from({ length: MAX_ROLE_KEYS + 1 }, (_, i) => `role_${i}`);
    expect(parseRolesBody({ grant: many }).ok).toBe(false);
  });

  it("rejects unknown top-level fields", () => {
    expect(parseRolesBody({ grant: ["coach"], membershipId: "x" }).ok).toBe(false);
    expect(parseRolesBody({ grant: ["coach"], clubId: "b" }).ok).toBe(false);
  });

  it("rejects a non-object body", () => {
    for (const body of [null, undefined, [], "grant"]) {
      expect(parseRolesBody(body).ok).toBe(false);
    }
  });
});

describe("roleAssignmentGuard", () => {
  it("protects club_owner and nothing else in the seeded catalogue", () => {
    expect(roleAssignmentGuard("club_owner")).toBe("protected");
    for (const key of ["club_admin", "coach", "team_manager", "player", "parent", "fan"]) {
      expect(roleAssignmentGuard(key)).toBe("assignable");
    }
  });

  it("declares club_owner as the only protected role", () => {
    expect(PROTECTED_CLUB_ROLES).toEqual(["club_owner"]);
  });
});

describe("transitions", () => {
  it("maps each action to its required source status", () => {
    expect(TRANSITION_FROM).toEqual({
      approve: "pending",
      suspend: "active",
      reinstate: "suspended",
    });
  });

  it("allows only the documented edges", () => {
    expect(canTransition("approve", "pending")).toBe(true);
    expect(canTransition("approve", "active")).toBe(false);
    expect(canTransition("approve", "rejected")).toBe(false);
    expect(canTransition("suspend", "active")).toBe(true);
    expect(canTransition("suspend", "suspended")).toBe(false);
    expect(canTransition("reinstate", "suspended")).toBe(true);
    expect(canTransition("reinstate", "active")).toBe(false);
    expect(canTransition("reinstate", "pending")).toBe(false);
  });

  it("explains the requirement without leaking member data", () => {
    const message = transitionMessage("approve", "active");
    expect(message).toContain("pending");
    expect(message).toContain("active");
    expect(message).not.toMatch(/@/);
  });
});
