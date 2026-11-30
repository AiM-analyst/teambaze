import { describe, expect, it } from "vitest";
import {
  isHttpUrl,
  isValidTimezone,
  PROTECTED_FIELDS,
  sanitise,
  validateClubPatch,
} from "./club-config";

/**
 * Unit tests for the Club Management API validation layer.
 *
 * These cover the cases a data-layer contract test cannot reach: invalid
 * payloads, protected-field rejection and sanitisation. Authorization is
 * covered by packages/database/tests/club-profile-route.test.ts plus live
 * HTTP checks against the auth-wrapped routes.
 */

function errorsOf(result: ReturnType<typeof validateClubPatch>) {
  return result.ok ? [] : result.errors;
}

function fieldsWithError(result: ReturnType<typeof validateClubPatch>): string[] {
  return errorsOf(result).map((e) => e.field);
}

describe("sanitise", () => {
  it("collapses whitespace and trims single-line values", () => {
    expect(sanitise("  Apex   Cricket   Club ")).toBe("Apex Cricket Club");
  });

  it("strips control characters", () => {
    expect(sanitise("Apex\u0000\u0007 Club")).toBe("Apex Club");
  });

  it("preserves line breaks for multi-line values", () => {
    expect(sanitise("Line one\n\n\n\nLine two", true)).toBe("Line one\n\nLine two");
  });

  it("normalises CRLF to LF", () => {
    expect(sanitise("Line one\r\nLine two", true)).toBe("Line one\nLine two");
  });
});

describe("isHttpUrl", () => {
  it("accepts http and https", () => {
    expect(isHttpUrl("https://apex.example.org")).toBe(true);
    expect(isHttpUrl("http://apex.example.org/logo.png")).toBe(true);
  });

  it("rejects dangerous and non-absolute schemes", () => {
    expect(isHttpUrl("javascript:alert(1)")).toBe(false);
    expect(isHttpUrl("data:text/html;base64,PHNjcmlwdD4=")).toBe(false);
    expect(isHttpUrl("file:///etc/passwd")).toBe(false);
    expect(isHttpUrl("/relative/path")).toBe(false);
    expect(isHttpUrl("not a url")).toBe(false);
  });
});

describe("isValidTimezone", () => {
  it("accepts IANA zones", () => {
    expect(isValidTimezone("Europe/London")).toBe(true);
    expect(isValidTimezone("Australia/Sydney")).toBe(true);
  });

  it("rejects unknown zones", () => {
    expect(isValidTimezone("Mars/Olympus_Mons")).toBe(false);
    expect(isValidTimezone("")).toBe(false);
  });
});

describe("validateClubPatch — payload shape", () => {
  it("rejects non-object bodies", () => {
    for (const body of [null, "string", 42, ["name"]]) {
      const result = validateClubPatch("profile", body);
      expect(result.ok).toBe(false);
    }
  });

  it("rejects an empty body", () => {
    const result = validateClubPatch("profile", {});
    expect(result.ok).toBe(false);
    expect(errorsOf(result)[0]?.message).toMatch(/at least one field/);
  });
});

describe("validateClubPatch — protected fields", () => {
  it("rejects every protected field by name", () => {
    for (const field of PROTECTED_FIELDS) {
      const result = validateClubPatch("profile", { [field]: "anything" });
      expect(result.ok).toBe(false);
      expect(fieldsWithError(result)).toContain(field);
    }
  });

  it("rejects a protected field even alongside valid fields", () => {
    const result = validateClubPatch("profile", { name: "Apex CC", clubStatus: "active" });
    expect(result.ok).toBe(false);
    expect(fieldsWithError(result)).toEqual(["clubStatus"]);
  });

  it("rejects protected fields on the settings endpoint too", () => {
    const result = validateClubPatch("settings", { timezone: "Europe/London", ownerUserId: "x" });
    expect(result.ok).toBe(false);
    expect(fieldsWithError(result)).toEqual(["ownerUserId"]);
  });

  it("rejects a client-supplied club id, so a body can never re-target the tenant", () => {
    for (const field of ["clubId", "id"]) {
      const result = validateClubPatch("profile", { [field]: "00000000-0000-4000-8000-000000000000" });
      expect(result.ok).toBe(false);
      expect(fieldsWithError(result)).toContain(field);
    }
  });
});

describe("validateClubPatch — unknown and cross-group fields", () => {
  it("rejects unknown fields", () => {
    const result = validateClubPatch("profile", { nickname: "The Sharks" });
    expect(result.ok).toBe(false);
    expect(errorsOf(result)[0]?.message).toMatch(/Unknown field/);
  });

  it("rejects settings fields on the profile endpoint", () => {
    const result = validateClubPatch("profile", { timezone: "Europe/London" });
    expect(result.ok).toBe(false);
    expect(errorsOf(result)[0]?.message).toMatch(/\/settings endpoint/);
  });

  it("rejects profile fields on the settings endpoint", () => {
    const result = validateClubPatch("settings", { name: "Apex CC" });
    expect(result.ok).toBe(false);
    expect(errorsOf(result)[0]?.message).toMatch(/\/profile endpoint/);
  });
});

describe("validateClubPatch — profile fields", () => {
  it("accepts a fully valid profile payload", () => {
    const result = validateClubPatch("profile", {
      name: "Apex Cricket Club",
      legalName: "Apex Cricket Club Ltd",
      description: "A community club.\nFounded 1923.",
      logoUrl: "https://cdn.example.org/logo.png",
      coverImageUrl: "https://cdn.example.org/cover.jpg",
      primaryColour: "#0F766E",
      secondaryColour: "#F8FAFC",
      contactEmail: "hello@apex.example.org",
      contactPhone: "+44 20 7946 0000",
      websiteUrl: "https://apex.example.org",
      address: "1 Pavilion Way",
      city: "London",
      state: "Greater London",
      country: "gb",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.values.country).toBe("GB"); // normalised to upper case
    expect(result.values.name).toBe("Apex Cricket Club");
  });

  it("keeps line breaks in description but collapses them in single-line fields", () => {
    const result = validateClubPatch("profile", {
      description: "Line one\n\nLine two",
      city: "  North   London ",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.values.description).toBe("Line one\n\nLine two");
    expect(result.values.city).toBe("North London");
  });

  it("rejects a null or empty required name", () => {
    expect(validateClubPatch("profile", { name: null }).ok).toBe(false);
    expect(validateClubPatch("profile", { name: "   " }).ok).toBe(false);
  });

  it("treats empty strings as clearing a nullable field", () => {
    const result = validateClubPatch("profile", { city: "", legalName: null });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.values.city).toBeNull();
    expect(result.values.legalName).toBeNull();
  });

  it("rejects invalid emails", () => {
    for (const email of ["not-an-email", "a@b", "a@b.c", "@example.org"]) {
      expect(validateClubPatch("profile", { contactEmail: email }).ok).toBe(false);
    }
  });

  it("rejects non-hex colours", () => {
    for (const colour of ["red", "#12345", "rgb(0,0,0)", "#GGGGGG"]) {
      expect(validateClubPatch("profile", { primaryColour: colour }).ok).toBe(false);
    }
  });

  it("rejects unsafe URLs", () => {
    for (const url of ["javascript:alert(1)", "data:text/html,x", "/relative"]) {
      expect(validateClubPatch("profile", { websiteUrl: url }).ok).toBe(false);
    }
  });

  it("rejects a country code that is not two letters", () => {
    expect(validateClubPatch("profile", { country: "GBR" }).ok).toBe(false);
    expect(validateClubPatch("profile", { country: "1X" }).ok).toBe(false);
  });

  it("rejects values longer than the column allows", () => {
    const result = validateClubPatch("profile", { name: "a".repeat(201) });
    expect(result.ok).toBe(false);
    expect(errorsOf(result)[0]?.message).toMatch(/200 characters/);
  });

  it("rejects wrong value types", () => {
    expect(validateClubPatch("profile", { name: 42 }).ok).toBe(false);
    expect(validateClubPatch("profile", { name: true }).ok).toBe(false);
    expect(validateClubPatch("profile", { name: ["Apex"] }).ok).toBe(false);
  });

  it("collects every error in one response", () => {
    const result = validateClubPatch("profile", {
      contactEmail: "nope",
      primaryColour: "red",
      clubStatus: "active",
    });
    expect(result.ok).toBe(false);
    expect(fieldsWithError(result).sort()).toEqual(["clubStatus", "contactEmail", "primaryColour"]);
  });
});

describe("validateClubPatch — settings fields", () => {
  it("accepts valid settings and normalises currency case", () => {
    const result = validateClubPatch("settings", { timezone: "Europe/London", currency: "gbp" });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.values.currency).toBe("GBP");
  });

  it("rejects an unknown time zone", () => {
    expect(validateClubPatch("settings", { timezone: "Mars/Olympus_Mons" }).ok).toBe(false);
  });

  it("rejects clearing a NOT NULL setting", () => {
    expect(validateClubPatch("settings", { timezone: null }).ok).toBe(false);
    expect(validateClubPatch("settings", { currency: "" }).ok).toBe(false);
  });

  it("rejects a malformed sport id and accepts a well-formed one", () => {
    expect(validateClubPatch("settings", { primarySportId: "cricket" }).ok).toBe(false);
    const ok = validateClubPatch("settings", {
      primarySportId: "00000000-0000-4000-8000-000000000000",
    });
    expect(ok.ok).toBe(true);
  });

  it("accepts clearing the optional primary sport", () => {
    const result = validateClubPatch("settings", { primarySportId: null });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.values.primarySportId).toBeNull();
  });

  it("rejects a currency that is not three letters", () => {
    expect(validateClubPatch("settings", { currency: "GB" }).ok).toBe(false);
    expect(validateClubPatch("settings", { currency: "GBPX" }).ok).toBe(false);
  });
});
