/**
 * Field whitelist, validation and serialisation for the Club Management API.
 *
 * Serves two routes that read/write the same `clubs` row:
 *   /api/clubs/[clubId]           → "profile"  group
 *   /api/clubs/[clubId]/settings  → "settings" group
 *
 * ("Settings" is a field grouping over the same row — the schema has no
 * separate club_settings table. See docs/CLUB-MANAGEMENT-API.md.)
 *
 * This module is deliberately PURE: no `next/*`, no DB, no request objects.
 * Route handlers own HTTP mapping and club scoping; this file owns exactly
 * two questions — "which fields may a client touch?" and "is this value
 * valid, and what is its normalised form?" That split is what makes it
 * unit-testable (./club-config.test.ts).
 *
 * SECURITY RULE: a client never names the club. Any `clubId`/`id` in a body
 * is rejected as unknown; the authorised id comes from withClubAccess()'s
 * context, and every query filters on it.
 */
import { isValidEmail } from "@teambaze/auth";
import type { Club } from "@teambaze/database";

/* ------------------------------------------------------------------ */
/* Field groups                                                        */
/* ------------------------------------------------------------------ */

export type ClubConfigTarget = "profile" | "settings";

export interface FieldError {
  field: string;
  message: string;
}

type Format = "email" | "url" | "colour" | "country" | "currency" | "timezone" | "phone" | "uuid";

interface FieldSpec {
  /** Max stored length — mirrors the varchar size in schema/clubs.ts. */
  max: number;
  /** Whether `null`/"" clears the column. NOT NULL columns must stay false. */
  nullable: boolean;
  /** Preserve line breaks (address, description). */
  multiline?: boolean;
  format?: Format;
}

/**
 * Writable profile fields. `slug` is NOT here on purpose: it is unique and
 * externally addressable, so renaming it is a redirect/migration problem,
 * not a profile edit.
 */
const PROFILE_SPECS = {
  name: { max: 200, nullable: false },
  legalName: { max: 255, nullable: true },
  description: { max: 5000, nullable: true, multiline: true },
  logoUrl: { max: 2048, nullable: true, format: "url" },
  coverImageUrl: { max: 2048, nullable: true, format: "url" },
  primaryColour: { max: 9, nullable: true, format: "colour" },
  secondaryColour: { max: 9, nullable: true, format: "colour" },
  contactEmail: { max: 255, nullable: true, format: "email" },
  contactPhone: { max: 32, nullable: true, format: "phone" },
  websiteUrl: { max: 2048, nullable: true, format: "url" },
  address: { max: 500, nullable: true, multiline: true },
  city: { max: 120, nullable: true },
  state: { max: 120, nullable: true },
  country: { max: 2, nullable: true, format: "country" },
} as const satisfies Record<string, FieldSpec>;

/** Writable settings fields. `timezone`/`currency` are NOT NULL. */
const SETTINGS_SPECS = {
  timezone: { max: 64, nullable: false, format: "timezone" },
  currency: { max: 3, nullable: false, format: "currency" },
  primarySportId: { max: 36, nullable: true, format: "uuid" },
} as const satisfies Record<string, FieldSpec>;

export const PROFILE_FIELDS: readonly string[] = Object.keys(PROFILE_SPECS);
export const SETTINGS_FIELDS: readonly string[] = Object.keys(SETTINGS_SPECS);

/**
 * Never writable, on any endpoint, by any role. Each is rejected loudly
 * (not silently dropped) so the refusal is observable and testable.
 * - id / createdAt / updatedAt : system columns
 * - slug                       : unique external address, rename needs redirects
 * - clubStatus                 : suspend/archive is a platform-operator action
 * - ownerUserId                : ownership transfer is a separate audited flow
 */
export const PROTECTED_FIELDS: readonly string[] = [
  "id",
  "slug",
  "clubStatus",
  "ownerUserId",
  "createdAt",
  "updatedAt",
];

const LABELS: Record<string, string> = {
  name: "Club name",
  legalName: "Legal name",
  description: "Description",
  logoUrl: "Logo URL",
  coverImageUrl: "Cover image URL",
  primaryColour: "Primary colour",
  secondaryColour: "Secondary colour",
  contactEmail: "Contact email",
  contactPhone: "Contact phone",
  websiteUrl: "Website URL",
  address: "Address",
  city: "City",
  state: "Region/state",
  country: "Country",
  timezone: "Time zone",
  currency: "Currency",
  primarySportId: "Primary sport",
  // Protected fields — labelled so refusals read as sentences.
  id: "Club ID",
  slug: "Club slug",
  clubStatus: "Club status",
  ownerUserId: "Owner",
  createdAt: "Creation date",
  updatedAt: "Last-updated date",
};

/* ------------------------------------------------------------------ */
/* Value checks                                                        */
/* ------------------------------------------------------------------ */

const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const HEX_COLOUR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const ISO_COUNTRY = /^[A-Za-z]{2}$/;
const ISO_CURRENCY = /^[A-Za-z]{3}$/;
/**
 * Shape-only: an ISO 4217 allowlist is a maintained constant, deliberately
 * not inlined here (see report §Limitations). "ZZZ" passes this check.
 */
const PHONE_RE = /^\+?[\d(][\d\s().-]{3,31}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function label(field: string): string {
  return LABELS[field] ?? field;
}

/**
 * Strip control characters and normalise whitespace. Stored text is NOT
 * HTML-escaped — escaping belongs at render, and mangling a club called
 * "Smith & Sons" on the way in would corrupt real data.
 */
export function sanitise(value: string, multiline = false): string {
  const stripped = value.replace(CONTROL_CHARS, "");
  if (!multiline) return stripped.replace(/\s+/g, " ").trim();
  return stripped
    .replace(/\r\n?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .split("\n")
    .map((line) => line.trim())
    .join("\n")
    .trim();
}

/** IANA time-zone check with no dependency: Intl throws on unknown zones. */
export function isValidTimezone(tz: string): boolean {
  if (tz.length === 0 || tz.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Absolute http(s) URLs only — blocks javascript:, data:, file:, relative paths. */
export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

type ValueResult = { ok: true; value: string | null } | { ok: false; message: string };

function validateValue(field: string, raw: unknown, spec: FieldSpec): ValueResult {
  const name = label(field);

  if (raw === null) {
    return spec.nullable
      ? { ok: true, value: null }
      : { ok: false, message: `${name} is required and cannot be cleared.` };
  }
  if (typeof raw !== "string") {
    return { ok: false, message: `${name} must be a string.` };
  }

  const cleaned = sanitise(raw, spec.multiline === true);

  if (cleaned.length === 0) {
    // An empty string means "clear" for nullable fields — friendlier for
    // HTML forms than forcing explicit nulls.
    return spec.nullable
      ? { ok: true, value: null }
      : { ok: false, message: `${name} cannot be empty.` };
  }
  if (cleaned.length > spec.max) {
    return { ok: false, message: `${name} must be ${spec.max} characters or fewer.` };
  }

  let out = cleaned;
  switch (spec.format) {
    case "email":
      if (!isValidEmail(out)) return { ok: false, message: `${name} must be a valid email address.` };
      break;
    case "url":
      if (!isHttpUrl(out)) return { ok: false, message: `${name} must be an http(s) URL.` };
      break;
    case "colour":
      if (!HEX_COLOUR.test(out))
        return { ok: false, message: `${name} must be a hex colour such as #0F766E.` };
      break;
    case "country":
      if (!ISO_COUNTRY.test(out))
        return { ok: false, message: `${name} must be a two-letter country code.` };
      out = out.toUpperCase();
      break;
    case "currency":
      if (!ISO_CURRENCY.test(out))
        return { ok: false, message: `${name} must be a three-letter currency code.` };
      out = out.toUpperCase();
      break;
    case "timezone":
      if (!isValidTimezone(out))
        return { ok: false, message: `${name} must be a valid IANA time zone.` };
      break;
    case "phone":
      if (!PHONE_RE.test(out))
        return { ok: false, message: `${name} must contain only digits and + ( ) - . characters.` };
      break;
    case "uuid":
      if (!UUID_RE.test(out))
        return { ok: false, message: `${name} must be a valid identifier.` };
      break;
    default:
      break;
  }
  return { ok: true, value: out };
}

/* ------------------------------------------------------------------ */
/* PATCH payload validation                                            */
/* ------------------------------------------------------------------ */

export type ClubPatchResult =
  | { ok: true; values: Record<string, string | null> }
  | { ok: false; errors: FieldError[] };

/**
 * Validate a PATCH body for one field group. All-or-nothing: any rejected
 * field fails the whole request, so a caller never gets a half-applied
 * update it did not ask for.
 */
export function validateClubPatch(target: ClubConfigTarget, body: unknown): ClubPatchResult {
  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    return {
      ok: false,
      errors: [{ field: "", message: "Request body must be a JSON object." }],
    };
  }

  const specs: Record<string, FieldSpec> =
    target === "profile" ? PROFILE_SPECS : SETTINGS_SPECS;
  const otherSpecs: Record<string, FieldSpec> =
    target === "profile" ? SETTINGS_SPECS : PROFILE_SPECS;
  const otherGroup = target === "profile" ? "settings" : "profile";

  const errors: FieldError[] = [];
  const values: Record<string, string | null> = {};
  const entries = Object.entries(body as Record<string, unknown>);

  for (const [key, raw] of entries) {
    if (PROTECTED_FIELDS.includes(key)) {
      errors.push({
        field: key,
        message: `${label(key)} is managed by the system and cannot be changed.`,
      });
      continue;
    }
    const spec = specs[key];
    if (!spec) {
      errors.push({
        field: key,
        message: otherSpecs[key]
          ? `${label(key)} is a club ${otherGroup} field — send it to the /${otherGroup} endpoint.`
          : `Unknown field "${key}".`,
      });
      continue;
    }
    const result = validateValue(key, raw, spec);
    if (result.ok) values[key] = result.value;
    else errors.push({ field: key, message: result.message });
  }

  if (entries.length === 0) {
    return {
      ok: false,
      errors: [{ field: "", message: "Request body must contain at least one field to update." }],
    };
  }
  return errors.length > 0 ? { ok: false, errors } : { ok: true, values };
}

/* ------------------------------------------------------------------ */
/* Read serialisation — explicit whitelists, never the raw row          */
/* ------------------------------------------------------------------ */

export interface ClubProfile {
  id: string;
  slug: string;
  name: string;
  legalName: string | null;
  description: string | null;
  logoUrl: string | null;
  coverImageUrl: string | null;
  primaryColour: string | null;
  secondaryColour: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  websiteUrl: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  /** Read-only here; changing status is a platform-operator action. */
  clubStatus: string;
  createdAt: string;
  updatedAt: string;
}

export interface ClubSettings {
  timezone: string;
  currency: string;
  primarySportId: string | null;
  updatedAt: string;
}

/** Whitelisted projection — never `select *` straight to the client. */
export function serialiseProfile(club: Club): ClubProfile {
  return {
    id: club.id,
    slug: club.slug,
    name: club.name,
    legalName: club.legalName,
    description: club.description,
    logoUrl: club.logoUrl,
    coverImageUrl: club.coverImageUrl,
    primaryColour: club.primaryColour,
    secondaryColour: club.secondaryColour,
    contactEmail: club.contactEmail,
    contactPhone: club.contactPhone,
    websiteUrl: club.websiteUrl,
    address: club.address,
    city: club.city,
    state: club.state,
    country: club.country,
    clubStatus: club.clubStatus,
    createdAt: club.createdAt.toISOString(),
    updatedAt: club.updatedAt.toISOString(),
  };
}

export function serialiseSettings(club: Club): ClubSettings {
  return {
    timezone: club.timezone,
    currency: club.currency,
    primarySportId: club.primarySportId,
    updatedAt: club.updatedAt.toISOString(),
  };
}
