/** Pure CSV parsing for the onboarding team import. */

export const TEAM_CSV_TEMPLATE = `name,ageGroup
First XI,Senior
Under 15,U15`;

export interface TeamImportRow {
  line: number;
  name: string;
  ageGroup: string | null;
}

export interface TeamImportError {
  line: number;
  message: string;
}

export interface ParsedTeamImport {
  rows: TeamImportRow[];
  errors: TeamImportError[];
  duplicates: number;
}

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let value = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (quoted) {
      if (char === '"' && line[index + 1] === '"') {
        value += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        value += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      cells.push(value.trim());
      value = "";
    } else {
      value += char;
    }
  }
  cells.push(value.trim());
  return cells;
}

function headerKey(value: string): string {
  return value.toLowerCase().replace(/[\s_-]+/g, "").trim();
}

function slug(value: string): string {
  return value.toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_-]+/g, "-").replace(/^-|-$/g, "");
}

/** Parse name/team and optional age-group columns, retaining row-level errors. */
export function parseTeamCsv(text: string): ParsedTeamImport {
  const rows: TeamImportRow[] = [];
  const errors: TeamImportError[] = [];
  const seen = new Set<string>();
  let duplicates = 0;
  const lines = text.replace(/^﻿/, "").split(/\r\n|\n|\r/).filter((line) => line.trim());
  if (lines.length === 0) return { rows, errors: [{ line: 0, message: "The file is empty." }], duplicates };

  const header = splitCsvLine(lines[0]).map(headerKey);
  const nameIndex = header.findIndex((key) => ["name", "team", "teamname", "squad", "squadname"].includes(key));
  const ageIndex = header.findIndex((key) => ["agegroup", "age", "group"].includes(key));
  if (nameIndex < 0) return { rows, errors: [{ line: 1, message: "The header row must include a name or team column." }], duplicates };

  for (let index = 1; index < lines.length; index += 1) {
    const line = index + 1;
    const cells = splitCsvLine(lines[index]);
    const name = cells[nameIndex]?.trim() ?? "";
    const ageGroup = ageIndex >= 0 ? cells[ageIndex]?.trim() ?? "" : "";
    if (name.length < 2) {
      errors.push({ line, message: "Enter a team name of at least 2 characters." });
      continue;
    }
    const teamSlug = slug(name);
    if (!teamSlug) {
      errors.push({ line, message: "The team name cannot form a valid identifier." });
      continue;
    }
    if (seen.has(teamSlug)) {
      duplicates += 1;
      errors.push({ line, message: "This team appears more than once in the file." });
      continue;
    }
    seen.add(teamSlug);
    rows.push({ line, name: name.slice(0, 200), ageGroup: ageGroup ? ageGroup.slice(0, 64) : null });
  }
  return { rows, errors, duplicates };
}
