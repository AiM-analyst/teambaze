import { describe, expect, it } from "vitest";
import {
  DEFAULT_LIMIT,
  MAX_LIMIT,
  MAX_OFFSET,
  MAX_SEARCH_LENGTH,
  MEMBERSHIP_STATUSES,
  MEMBERSHIP_TYPES,
  canSeeMemberEmail,
  escapeLike,
  isMembershipId,
  parseMemberQuery,
  serialiseMember,
  type MemberRowInput,
} from "./club-members";

function parse(query: string) {
  return parseMemberQuery(new URLSearchParams(query));
}

function ok(query: string) {
  const result = parse(query);
  if (!result.ok) throw new Error(`expected ok, got ${JSON.stringify(result.errors)}`);
  return result.value;
}

function errors(query: string) {
  const result = parse(query);
  if (result.ok) throw new Error(`expected failure, got ${JSON.stringify(result.value)}`);
  return result.errors;
}

describe("parseMemberQuery — defaults", () => {
  it("applies the default page window", () => {
    expect(ok("")).toEqual({ limit: DEFAULT_LIMIT, offset: 0 });
  });

  it("leaves filters undefined when absent", () => {
    const value = ok("");
    expect(value.status).toBeUndefined();
    expect(value.type).toBeUndefined();
    expect(value.q).toBeUndefined();
  });
});

describe("parseMemberQuery — enum filters", () => {
  it("accepts every membership status", () => {
    for (const status of MEMBERSHIP_STATUSES) {
      expect(ok(`status=${status}`).status).toBe(status);
    }
  });

  it("accepts every membership type", () => {
    for (const type of MEMBERSHIP_TYPES) {
      expect(ok(`type=${type}`).type).toBe(type);
    }
  });

  it("rejects an unknown status", () => {
    expect(errors("status=banned").map((e) => e.field)).toEqual(["status"]);
  });

  it("rejects an unknown type", () => {
    expect(errors("type=coach").map((e) => e.field)).toEqual(["type"]);
  });

  it("treats empty values as absent", () => {
    expect(ok("status=&type=")).toEqual({ limit: DEFAULT_LIMIT, offset: 0 });
  });

  it("is case sensitive — no silent coercion", () => {
    expect(errors("status=ACTIVE").map((e) => e.field)).toEqual(["status"]);
  });
});

describe("parseMemberQuery — unknown parameters", () => {
  it("rejects an unknown parameter instead of ignoring it", () => {
    const fields = errors("staus=active").map((e) => e.field);
    expect(fields).toEqual(["staus"]);
  });

  it("rejects a club-scoping attempt in the query string", () => {
    expect(errors("clubId=some-other-club").map((e) => e.field)).toEqual(["clubId"]);
  });

  it("reports each distinct unknown parameter once", () => {
    const fields = errors("foo=1&foo=2&bar=3").map((e) => e.field).sort();
    expect(fields).toEqual(["bar", "foo"]);
  });
});

describe("parseMemberQuery — search term", () => {
  it("trims and collapses whitespace", () => {
    expect(ok("q=%20%20Jane%20%20%20Doe%20").q).toBe("Jane Doe");
  });

  it("strips control characters", () => {
    expect(ok("q=Ja%00ne%1F").q).toBe("Jane");
  });

  it("treats blank search as absent", () => {
    expect(ok("q=%20%20").q).toBeUndefined();
  });

  it("rejects a single-character search", () => {
    expect(errors("q=a").map((e) => e.field)).toEqual(["q"]);
  });

  it("accepts a two-character search", () => {
    expect(ok("q=ab").q).toBe("ab");
  });

  it("accepts a search at the length cap", () => {
    const q = "a".repeat(MAX_SEARCH_LENGTH);
    expect(ok(`q=${q}`).q).toBe(q);
  });

  it("rejects a search over the length cap", () => {
    const q = "a".repeat(MAX_SEARCH_LENGTH + 1);
    expect(errors(`q=${q}`).map((e) => e.field)).toEqual(["q"]);
  });
});

describe("parseMemberQuery — pagination bounds", () => {
  it("accepts limit and offset", () => {
    expect(ok("limit=10&offset=20")).toEqual({ limit: 10, offset: 20 });
  });

  it("accepts limit=1", () => {
    expect(ok("limit=1").limit).toBe(1);
  });

  it("rejects limit=0", () => {
    expect(errors("limit=0").map((e) => e.field)).toEqual(["limit"]);
  });

  it("rejects limit above the maximum", () => {
    expect(errors(`limit=${MAX_LIMIT + 1}`).map((e) => e.field)).toEqual(["limit"]);
  });

  it("accepts limit at the maximum", () => {
    expect(ok(`limit=${MAX_LIMIT}`).limit).toBe(MAX_LIMIT);
  });

  it("accepts offset=0 and rejects offset above the maximum", () => {
    expect(ok("offset=0").offset).toBe(0);
    expect(errors(`offset=${MAX_OFFSET + 1}`).map((e) => e.field)).toEqual(["offset"]);
  });

  it("rejects negative and non-numeric values", () => {
    expect(errors("limit=-5").map((e) => e.field)).toEqual(["limit"]);
    expect(errors("offset=abc").map((e) => e.field)).toEqual(["offset"]);
    expect(errors("limit=1.5").map((e) => e.field)).toEqual(["limit"]);
  });

  it("treats empty pagination values as absent", () => {
    expect(ok("limit=&offset=")).toEqual({ limit: DEFAULT_LIMIT, offset: 0 });
  });
});

describe("parseMemberQuery — multiple errors", () => {
  it("collects every rejected field in one response", () => {
    const fields = errors("status=banned&type=coach&limit=0").map((e) => e.field).sort();
    expect(fields).toEqual(["limit", "status", "type"]);
  });
});

describe("escapeLike", () => {
  it("leaves ordinary text untouched", () => {
    expect(escapeLike("Jane Doe")).toBe("Jane Doe");
  });

  it("escapes percent, underscore and backslash", () => {
    expect(escapeLike("50%_off\\")).toBe("50\\%\\_off\\\\");
  });

  it("does not make the pattern a wildcard", () => {
    expect(escapeLike("%")).toBe("\\%");
  });
});

describe("isMembershipId", () => {
  it("accepts a UUID", () => {
    expect(isMembershipId("6ec00845-2866-452e-8554-83783de92833")).toBe(true);
  });

  it("accepts uppercase UUIDs", () => {
    expect(isMembershipId("6EC00845-2866-452E-8554-83783DE92833")).toBe(true);
  });

  it("rejects non-UUID values", () => {
    for (const value of ["", "abc", "1", "6ec00845", "6ec00845-2866-452e-8554-83783de9283", "'; DROP TABLE users; --"]) {
      expect(isMembershipId(value)).toBe(false);
    }
  });
});

describe("canSeeMemberEmail", () => {
  it("fails closed with no permissions", () => {
    expect(canSeeMemberEmail(new Set())).toBe(false);
  });

  it("fails closed with members.view only", () => {
    expect(canSeeMemberEmail(new Set(["members.view"]))).toBe(false);
  });

  it("fails closed for unrelated permissions", () => {
    expect(canSeeMemberEmail(new Set(["club.view", "club.manage"]))).toBe(false);
  });

  it("opens for each management permission", () => {
    for (const permission of ["members.create", "members.approve", "members.suspend"]) {
      expect(canSeeMemberEmail(new Set(["members.view", permission]))).toBe(true);
    }
  });
});

const ROW: MemberRowInput = {
  membership: {
    id: "11111111-1111-4111-8111-111111111111",
    membershipNumber: "APEX-0007",
    membershipStatus: "active",
    membershipType: "player",
    joinedAt: new Date("2026-01-02T03:04:05.000Z"),
    approvedAt: new Date("2026-01-03T00:00:00.000Z"),
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
  },
  user: {
    id: "22222222-2222-4222-8222-222222222222",
    displayName: "Jane Doe",
    firstName: "Jane",
    lastName: "Doe",
    profileImageUrl: null,
    email: "jane@apex.example.org",
  },
  roles: ["player", "coach"],
};

describe("serialiseMember", () => {
  it("projects the whitelisted fields only", () => {
    const member = serialiseMember(ROW, true);
    expect(member).toEqual({
      membershipId: "11111111-1111-4111-8111-111111111111",
      membershipNumber: "APEX-0007",
      status: "active",
      type: "player",
      joinedAt: "2026-01-02T03:04:05.000Z",
      approvedAt: "2026-01-03T00:00:00.000Z",
      createdAt: "2026-01-01T00:00:00.000Z",
      user: {
        id: "22222222-2222-4222-8222-222222222222",
        displayName: "Jane Doe",
        firstName: "Jane",
        lastName: "Doe",
        profileImageUrl: null,
        email: "jane@apex.example.org",
        emailMasked: "j•••@apex.example.org",
      },
      roles: ["coach", "player"],
    junior: false,
    });
  });

  it("sorts roles for stable output", () => {
    const roles = serialiseMember({ ...ROW, roles: ["player", "admin", "coach"] }, true).roles;
    expect(roles).toEqual(["admin", "coach", "player"]);
  });

  it("does not mutate the input roles array", () => {
    const input = [...ROW.roles];
    serialiseMember({ ...ROW, roles: input }, true);
    expect(input).toEqual(["player", "coach"]);
  });

  it("never leaks the email when the caller may not see it", () => {
    const member = serialiseMember(ROW, false);
    expect(member.user.email).toBeNull();
    expect(member.user.emailMasked).toBe("j•••@apex.example.org");
    expect(JSON.stringify(member)).not.toContain("jane@apex.example.org");
  });

  it("keeps null dates as null", () => {
    const member = serialiseMember(
      { ...ROW, membership: { ...ROW.membership, joinedAt: null, approvedAt: null } },
      true,
    );
    expect(member.joinedAt).toBeNull();
    expect(member.approvedAt).toBeNull();
  });

  it("keeps a null membership number and display name as null", () => {
    const member = serialiseMember(
      {
        ...ROW,
        membership: { ...ROW.membership, membershipNumber: null },
        user: { ...ROW.user, displayName: null },
      },
      true,
    );
    expect(member.membershipNumber).toBeNull();
    expect(member.user.displayName).toBeNull();
  });

  it("returns an empty roles array when the member has none", () => {
    expect(serialiseMember({ ...ROW, roles: [] }, true).roles).toEqual([]);
  });
});
