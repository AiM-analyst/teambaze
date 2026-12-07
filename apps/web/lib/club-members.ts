/**
 * Query parsing and serialisation for the club members API
 * (`/api/clubs/[clubId]/members`).
 *
 * Pure module: no `next/*`, no DB. Route handlers own HTTP mapping, the
 * club filter and the queries; this file owns "what did the client ask
 * for, and is it a legal request?" and "what may this caller see?".
 *
 * PII RULE: a member directory is personal data. Holding `members.view`
 * shows the directory (name, roles, status). The member's email address is
 * returned only to callers who also hold a *management* permission —
 * `members.create`, `members.approve` or `members.suspend`. Everyone else
 * gets `email: null` and a masked form in `emailMasked`. This fails closed:
 * a new role granted only `members.view` cannot leak addresses by accident.
 */
import { maskEmail } from "@teambaze/auth";

/* ------------------------------------------------------------------ */
/* Vocabulary — mirrors the pg enums in schema/enums.ts                */
/* ------------------------------------------------------------------ */

export const MEMBERSHIP_STATUSES = [
  "pending",
  "active",
  "rejected",
  "suspended",
  "inactive",
] as const;

export const MEMBERSHIP_TYPES = ["player", "parent", "staff", "fan", "general"] as const;

export type MembershipStatus = (typeof MEMBERSHIP_STATUSES)[number];
export type MembershipType = (typeof MEMBERSHIP_TYPES)[number];

/** Permissions that unlock a member's email address. */
export const EMAIL_VISIBLE_PERMISSIONS = [
  "members.create",
  "members.approve",
  "members.suspend",
] as const;

export const DEFAULT_LIMIT = 25;
export const MAX_LIMIT = 100;
export const MAX_OFFSET = 10_000;
export const MAX_SEARCH_LENGTH = 100;
export const MIN_SEARCH_LENGTH = 2;

const ALLOWED_PARAMS = ["status", "type", "q", "limit", "offset"] as const;

/* ------------------------------------------------------------------ */
/* Query parsing                                                       */
/* ------------------------------------------------------------------ */

export interface FieldError {
  field: string;
  message: string;
}

export interface MemberQuery {
  status?: MembershipStatus;
  type?: MembershipType;
  /** Search term, already trimmed. Changes matching (display name / email). */
  q?: string;
  limit: number;
  offset: number;
}

export type MemberQueryResult =
  | { ok: true; value: MemberQuery }
  | { ok: false; errors: FieldError[] };

/**
 * Parse and validate `?status=&type=&q=&limit=&offset=`.
 *
 * Strict: unknown parameters are rejected rather than ignored, so a typo
 * (`?staus=active`) fails loudly instead of silently returning unfiltered
 * data. Every value is bounded so a caller cannot force an unbounded scan.
 */
export function parseMemberQuery(params: URLSearchParams): MemberQueryResult {
  const errors: FieldError[] = [];
  const value: MemberQuery = { limit: DEFAULT_LIMIT, offset: 0 };

  for (const key of new Set(params.keys())) {
    if (!(ALLOWED_PARAMS as readonly string[]).includes(key)) {
      errors.push({
        field: key,
        message: `Unknown query parameter "${key}". Allowed: ${ALLOWED_PARAMS.join(", ")}.`,
      });
    }
  }

  const status = params.get("status");
  if (status !== null && status !== "") {
    if (!(MEMBERSHIP_STATUSES as readonly string[]).includes(status)) {
      errors.push({
        field: "status",
        message: `Status must be one of: ${MEMBERSHIP_STATUSES.join(", ")}.`,
      });
    } else {
      value.status = status as MembershipStatus;
    }
  }

  const type = params.get("type");
  if (type !== null && type !== "") {
    if (!(MEMBERSHIP_TYPES as readonly string[]).includes(type)) {
      errors.push({ field: "type", message: `Type must be one of: ${MEMBERSHIP_TYPES.join(", ")}.` });
    } else {
      value.type = type as MembershipType;
    }
  }

  const q = params.get("q");
  if (q !== null) {
    const trimmed = q.replace(/[\u0000-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim();
    if (trimmed.length > 0) {
      if (trimmed.length < MIN_SEARCH_LENGTH) {
        errors.push({
          field: "q",
          message: `Search needs at least ${MIN_SEARCH_LENGTH} characters.`,
        });
      } else if (trimmed.length > MAX_SEARCH_LENGTH) {
        errors.push({
          field: "q",
          message: `Search must be ${MAX_SEARCH_LENGTH} characters or fewer.`,
        });
      } else {
        value.q = trimmed;
      }
    }
  }

  const limit = parseBoundedInt(params.get("limit"), "limit", 1, MAX_LIMIT, errors);
  if (limit !== undefined) value.limit = limit;

  const offset = parseBoundedInt(params.get("offset"), "offset", 0, MAX_OFFSET, errors);
  if (offset !== undefined) value.offset = offset;

  return errors.length > 0 ? { ok: false, errors } : { ok: true, value };
}

function parseBoundedInt(
  raw: string | null,
  field: string,
  min: number,
  max: number,
  errors: FieldError[],
): number | undefined {
  if (raw === null || raw === "") return undefined;
  if (!/^\d+$/.test(raw)) {
    errors.push({ field, message: `${field} must be a whole number.` });
    return undefined;
  }
  const n = Number(raw);
  if (!Number.isSafeInteger(n) || n < min || n > max) {
    errors.push({ field, message: `${field} must be between ${min} and ${max}.` });
    return undefined;
  }
  return n;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Path-param check for `:membershipId`, before any query runs. */
export function isMembershipId(value: string): boolean {
  return UUID_RE.test(value);
}

/**
 * Escape LIKE metacharacters so a search for "50%" or "a_b" matches those
 * literal strings instead of acting as a wildcard.
 */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

/* ------------------------------------------------------------------ */
/* Read serialisation                                                  */
/* ------------------------------------------------------------------ */

export interface MemberUser {
  id: string;
  displayName: string | null;
  firstName: string | null;
  lastName: string | null;
  profileImageUrl: string | null;
  /** Full address — null unless the caller holds a management permission. */
  email: string | null;
  /** Always present; the only form non-managers ever see. */
  emailMasked: string;
}

export interface MemberSummary {
  membershipId: string;
  membershipNumber: string | null;
  status: MembershipStatus;
  type: MembershipType;
  joinedAt: string | null;
  approvedAt: string | null;
  createdAt: string;
  user: MemberUser;
  roles: string[];
  /** Under 18 — staff roles are not assignable. */
  junior: boolean;
}

export interface MemberRowInput {
  membership: {
    id: string;
    membershipNumber: string | null;
    membershipStatus: string;
    membershipType: string;
    joinedAt: Date | null;
    approvedAt: Date | null;
    createdAt: Date;
  };
  user: {
    id: string;
    displayName: string | null;
    firstName: string | null;
    lastName: string | null;
    profileImageUrl: string | null;
    email: string;
  };
  roles: string[];
  /** Optional: list queries do not load player profiles, so it defaults to false. */
  junior?: boolean;
}

/** Whether this caller may see member email addresses. */
export function canSeeMemberEmail(permissions: ReadonlySet<string>): boolean {
  return EMAIL_VISIBLE_PERMISSIONS.some((p) => permissions.has(p));
}

export function serialiseMember(row: MemberRowInput, canSeeEmail: boolean): MemberSummary {
  return {
    membershipId: row.membership.id,
    membershipNumber: row.membership.membershipNumber,
    status: row.membership.membershipStatus as MembershipStatus,
    type: row.membership.membershipType as MembershipType,
    joinedAt: row.membership.joinedAt?.toISOString() ?? null,
    approvedAt: row.membership.approvedAt?.toISOString() ?? null,
    createdAt: row.membership.createdAt.toISOString(),
    user: {
      id: row.user.id,
      displayName: row.user.displayName,
      firstName: row.user.firstName,
      lastName: row.user.lastName,
      profileImageUrl: row.user.profileImageUrl,
      email: canSeeEmail ? row.user.email : null,
      emailMasked: maskEmail(row.user.email),
    },
    roles: [...row.roles].sort(),
    junior: row.junior ?? false,
  };
}
