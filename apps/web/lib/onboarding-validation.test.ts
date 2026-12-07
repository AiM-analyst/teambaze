import { describe, expect, it } from "vitest";
import { slugify, validateBranding, validateClubCreate, validateInvitation, validateTeamCreate } from "./onboarding-validation";

describe("onboarding validation", () => {
  it("validates club creation", () => {
    expect(validateClubCreate({ name: "Test CC", organisationType: "club" }).ok).toBe(true);
    expect(validateClubCreate({ name: "", organisationType: "league" }).ok).toBe(false);
  });
  it("normalises club names so the duplicate check is case-insensitive", () => {
    expect(slugify("  Test CC  ")).toBe(slugify("test cc"));
    expect(slugify("TEST CC")).toBe("test-cc");
  });
  it("slugifies team names", () => {
    expect(validateTeamCreate({ name: "Under 15!" })).toMatchObject({ ok: true, value: { slug: "under-15" } });
  });
  it("refuses privileged invitation roles", () => {
    expect(validateInvitation({ email: "a@b.co", intendedRole: "club_owner" }).ok).toBe(false);
    expect(validateInvitation({ email: "a@b.co", intendedRole: "coach" }).ok).toBe(true);
  });
  it("validates brand colours and social URLs", () => {
    expect(validateBranding({ primaryColour: "#0B1220", socialProfiles: { website: "https://example.com" } }).ok).toBe(true);
    expect(validateBranding({ primaryColour: "red" }).ok).toBe(false);
    const unsafe = validateBranding({ socialProfiles: { website: "javascript:alert(1)" } });
    if (unsafe.ok) expect(unsafe.value.socialProfiles).toEqual({});
  });
});
