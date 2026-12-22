import { describe, expect, it } from "vitest";
import { MEMBER_CSV_TEMPLATE, parseMemberCsv, splitCsvLine } from "./member-import";

describe("member CSV import", () => {
  it("splits quoted fields, escaped quotes and commas", () => {
    expect(splitCsvLine('a,"b,c",d')).toEqual(["a", "b,c", "d"]);
    expect(splitCsvLine('"He said ""hi""",x')).toEqual(['He said "hi"', "x"]);
    expect(splitCsvLine("  padded , value ")).toEqual(["padded", "value"]);
  });

  it("parses the shipped template", () => {
    const parsed = parseMemberCsv(MEMBER_CSV_TEMPLATE);
    expect(parsed.errors).toEqual([]);
    expect(parsed.rows).toHaveLength(2);
    expect(parsed.rows[0]).toMatchObject({
      email: "jordan@example.com",
      membershipType: "player",
      team: "First XI",
    });
  });

  it("accepts header aliases and an email-only file", () => {
    const parsed = parseMemberCsv("Email Address\nsomeone@example.com\n");
    expect(parsed.errors).toEqual([]);
    expect(parsed.rows).toHaveLength(1);
    expect(parsed.rows[0].membershipType).toBe("general");
  });

  it("rejects a file with no email column", () => {
    const parsed = parseMemberCsv("firstName,lastName\nAda,Lovelace\n");
    expect(parsed.rows).toHaveLength(0);
    expect(parsed.errors[0].message).toContain("email");
  });

  it("reports invalid emails and unknown membership types by line", () => {
    const parsed = parseMemberCsv(
      ["email,membershipType", "not-an-email,player", "ok@example.com,wizard"].join("\n"),
    );
    expect(parsed.rows).toHaveLength(0);
    expect(parsed.errors.map((error) => error.line)).toEqual([2, 3]);
  });

  it("drops duplicate emails within the file and counts them", () => {
    const parsed = parseMemberCsv(
      ["email", "dup@example.com", "DUP@example.com", "other@example.com"].join("\n"),
    );
    expect(parsed.rows).toHaveLength(2);
    expect(parsed.duplicates).toBe(1);
  });

  it("normalises CRLF line endings and a BOM", () => {
    const parsed = parseMemberCsv("﻿email\r\none@example.com\r\n");
    expect(parsed.rows).toHaveLength(1);
    expect(parsed.rows[0].email).toBe("one@example.com");
  });
});
