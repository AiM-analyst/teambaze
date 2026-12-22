import { describe, expect, it } from "vitest";
import { parseTeamCsv } from "./team-import";

describe("team CSV import", () => {
  it("parses team names and age groups", () => {
    const result = parseTeamCsv("name,ageGroup\nFirst XI,Senior\nUnder 15,U15");
    expect(result.rows).toEqual([
      { line: 2, name: "First XI", ageGroup: "Senior" },
      { line: 3, name: "Under 15", ageGroup: "U15" },
    ]);
    expect(result.errors).toEqual([]);
  });

  it("accepts team and squad header aliases and reports duplicates", () => {
    const result = parseTeamCsv("team,group\nFirst XI,Senior\nFirst XI,U19");
    expect(result.rows).toHaveLength(1);
    expect(result.duplicates).toBe(1);
    expect(result.errors[0]?.message).toMatch(/more than once/);
  });

  it("rejects a file without a team column", () => {
    const result = parseTeamCsv("email\nteam@example.com");
    expect(result.rows).toEqual([]);
    expect(result.errors[0]?.message).toMatch(/name or team column/);
  });
});
