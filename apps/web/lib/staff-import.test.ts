import { describe, expect, it } from "vitest";
import { parseStaffCsv } from "./staff-import";

describe("staff CSV import", () => {
  it("parses names, emails and roles", () => {
    const result = parseStaffCsv("firstName,lastName,email,intendedRole\nAIM,DC Services,aim@example.com,coach");
    expect(result.rows[0]).toMatchObject({ firstName: "AIM", lastName: "DC Services", email: "aim@example.com", intendedRole: "coach" });
    expect(result.errors).toEqual([]);
  });

  it("accepts the membershipType alias and normalises manager", () => {
    const result = parseStaffCsv("email,membershipType\nmanager@example.com,manager");
    expect(result.rows[0]?.intendedRole).toBe("team_manager");
  });

  it("reports invalid emails and roles", () => {
    const result = parseStaffCsv("email,role\nnot-an-email,coach\nvalid@example.com,player");
    expect(result.rows).toEqual([]);
    expect(result.errors).toHaveLength(2);
  });
});
