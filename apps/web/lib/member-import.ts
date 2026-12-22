/**
 * Pure CSV parsing/validation for member import.
 *
 * Kept free of database and framework imports so it can be unit-tested
 * directly. The route handler owns all authorisation and persistence; this
 * module only decides what a row means and whether it is well-formed.
 */

export const IMPORT_MEMBERSHIP_TYPES = [
  "player",
  "coach",
  "team_manager",
  "volunteer",
  "parent",
  "general",
] as const;
export type ImportMembershipType = (typeof IMPORT_MEMBERSHIP_TYPES)[number];

export interface ImportRow {
  /** 1-based line number in the original file, for error reporting. */
  line: number;
  firstName: string;
  lastName: string;
  email: string;
  membershipType: ImportMembershipType;
  team: string | null;
}

export interface ImportRowError {
  line: number;
  message: string;
}

export interface ParsedImport {
  rows: ImportRow[];
  errors: ImportRowError[];
  /** Rows dropped because the same email appeared earlier in the file. */
  duplicates: number;
}

const MAX_ROWS = 500;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** RFC4180-ish splitter: handles quoted fields, escaped quotes and CRLF. */
export function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (inQuotes) {
      if (char === '"') {
        if (line[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      out.push(field);
      field = "";
    } else {
      field += char;
    }
  }
  out.push(field);
  return out.map((value) => value.trim());
}

const HEADER_ALIASES: Record<string, keyof ImportRow | "team"> = {
  firstname: "firstName",
  "first name": "firstName",
  first: "firstName",
  lastname: "lastName",
  "last name": "lastName",
  last: "lastName",
  surname: "lastName",
  email: "email",
  "email address": "email",
  membershiptype: "membershipType",
  "membership type": "membershipType",
  type: "membershipType",
  role: "membershipType",
  team: "team",
  squad: "team",
};

function normaliseHeader(value: string): string {
  return value.toLowerCase().replace(/[\s_]+/g, " ").trim();
}

function normaliseType(value: string): ImportMembershipType | null {
  const key = value.toLowerCase().replace(/[\s-]+/g, "_").trim();
  if (!key) return "general";
  const aliases: Record<string, ImportMembershipType> = {
    player: "player",
    coach: "coach",
    team_manager: "team_manager",
    manager: "team_manager",
    volunteer: "volunteer",
    parent: "parent",
    guardian: "parent",
    general: "general",
    member: "general",
    general_member: "general",
  };
  return aliases[key] ?? null;
}

/**
 * Parse a CSV file into validated rows.
 *
 * A header row is required and must contain at least an email column; name
 * columns are optional (an email-only import is legitimate). Unknown columns
 * are ignored rather than rejected, so a spreadsheet export can be pasted
 * straight in.
 */
export function parseMemberCsv(text: string): ParsedImport {
  const errors: ImportRowError[] = [];
  const rows: ImportRow[] = [];
  const seen = new Set<string>();
  let duplicates = 0;

  const lines = text
    .replace(/^﻿/, "")
    .split(/\r\n|\n|\r/)
    .filter((line) => line.trim().length > 0);

  if (lines.length === 0) {
    return { rows, errors: [{ line: 0, message: "The file is empty." }], duplicates };
  }

  const header = splitCsvLine(lines[0]).map(normaliseHeader);
  const index = new Map<string, number>();
  header.forEach((name, position) => {
    const mapped = HEADER_ALIASES[name];
    if (mapped && !index.has(mapped)) index.set(mapped, position);
  });

  if (!index.has("email")) {
    return {
      rows,
      errors: [{ line: 1, message: "The header row must include an 'email' column." }],
      duplicates,
    };
  }

  for (let i = 1; i < lines.length; i += 1) {
    if (rows.length >= MAX_ROWS) {
      errors.push({ line: i + 1, message: `Import is limited to ${MAX_ROWS} rows per file.` });
      break;
    }
    const cells = splitCsvLine(lines[i]);
    const get = (key: string): string => {
      const position = index.get(key);
      return position === undefined ? "" : (cells[position] ?? "").trim();
    };

    const email = get("email").toLowerCase();
    if (!email) {
      errors.push({ line: i + 1, message: "Missing email address." });
      continue;
    }
    if (!EMAIL_RE.test(email)) {
      errors.push({ line: i + 1, message: `"${email}" is not a valid email address.` });
      continue;
    }
    if (seen.has(email)) {
      duplicates += 1;
      continue;
    }
    const membershipType = normaliseType(get("membershipType"));
    if (!membershipType) {
      errors.push({
        line: i + 1,
        message: `Unknown membership type "${get("membershipType")}". Use one of: ${IMPORT_MEMBERSHIP_TYPES.join(", ")}.`,
      });
      continue;
    }

    seen.add(email);
    rows.push({
      line: i + 1,
      firstName: get("firstName").slice(0, 100),
      lastName: get("lastName").slice(0, 100),
      email,
      membershipType,
      team: get("team") || null,
    });
  }

  return { rows, errors, duplicates };
}

/** The template the UI offers for download — keeps the header in one place. */
export const MEMBER_CSV_TEMPLATE = [
  "firstName,lastName,email,membershipType,team",
  "Jordan,Player,jordan@example.com,player,First XI",
  "Taylor,Coach,taylor@example.com,coach,First XI",
].join("\n");
