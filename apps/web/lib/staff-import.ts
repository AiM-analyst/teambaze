/** Pure CSV parsing for bulk staff invitations during onboarding. */

/** Neutral examples only — never prefill a user's real stakeholder data. */
export const STAFF_CSV_TEMPLATE = `firstName,lastName,email,intendedRole
Jordan,Example,jordan@example.com,coach
Taylor,Example,taylor@example.com,team_manager`;

export const STAFF_INVITATION_ROLES = [
  "coach",
  "club_admin",
  "team_manager",
  "finance_officer",
  "webmaster",
  "general_member",
] as const;
export type StaffInvitationRole = (typeof STAFF_INVITATION_ROLES)[number];

export interface StaffImportRow {
  line: number;
  firstName: string;
  lastName: string;
  email: string;
  intendedRole: StaffInvitationRole;
}

export interface StaffImportError { line: number; message: string }
export interface ParsedStaffImport { rows: StaffImportRow[]; errors: StaffImportError[]; duplicates: number }

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let value = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (quoted) {
      if (char === '"' && line[index + 1] === '"') { value += '"'; index += 1; }
      else if (char === '"') quoted = false;
      else value += char;
    } else if (char === '"') quoted = true;
    else if (char === ",") { cells.push(value.trim()); value = ""; }
    else value += char;
  }
  cells.push(value.trim());
  return cells;
}

function headerKey(value: string): string { return value.toLowerCase().replace(/[\s_-]+/g, "").trim(); }

function role(value: string): StaffInvitationRole | null {
  const normalised = value.toLowerCase().replace(/[\s-]+/g, "_").trim();
  if (normalised === "manager") return "team_manager";
  if (normalised === "general") return "general_member";
  return (STAFF_INVITATION_ROLES as readonly string[]).includes(normalised)
    ? normalised as StaffInvitationRole
    : null;
}

export function parseStaffCsv(text: string): ParsedStaffImport {
  const rows: StaffImportRow[] = [];
  const errors: StaffImportError[] = [];
  const seen = new Set<string>();
  let duplicates = 0;
  const lines = text.replace(/^﻿/, "").split(/\r\n|\n|\r/).filter((line) => line.trim());
  if (lines.length === 0) return { rows, errors: [{ line: 0, message: "The file is empty." }], duplicates };
  const header = splitCsvLine(lines[0]).map(headerKey);
  const indexOf = (...names: string[]) => header.findIndex((key) => names.includes(key));
  const emailIndex = indexOf("email", "emailaddress");
  const roleIndex = indexOf("intendedrole", "role", "membershiptype", "type");
  const firstIndex = indexOf("firstname", "first");
  const lastIndex = indexOf("lastname", "last", "surname");
  if (emailIndex < 0) return { rows, errors: [{ line: 1, message: "The header row must include an email column." }], duplicates };
  if (roleIndex < 0) return { rows, errors: [{ line: 1, message: "The header row must include an intendedRole or role column." }], duplicates };

  for (let index = 1; index < lines.length; index += 1) {
    const line = index + 1;
    const cells = splitCsvLine(lines[index]);
    const email = cells[emailIndex]?.trim().toLowerCase() ?? "";
    const intendedRole = role(cells[roleIndex] ?? "");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { errors.push({ line, message: "Enter a valid email address." }); continue; }
    if (!intendedRole) { errors.push({ line, message: "Choose a valid staff role." }); continue; }
    if (seen.has(email)) { duplicates += 1; errors.push({ line, message: "This email appears more than once in the file." }); continue; }
    seen.add(email);
    rows.push({
      line,
      firstName: (cells[firstIndex] ?? "").slice(0, 100),
      lastName: (cells[lastIndex] ?? "").slice(0, 100),
      email,
      intendedRole,
    });
  }
  return { rows, errors, duplicates };
}
