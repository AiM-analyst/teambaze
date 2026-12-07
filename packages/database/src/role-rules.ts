/**
 * Role combination rules.
 *
 * A person may hold several roles in one club — a coach can also play, a
 * player can also be a parent, an admin can also coach. What must never
 * happen is a safeguarding inversion: a junior (under-18) member holding a
 * position of authority over other children.
 *
 * These rules are pure so they can be unit-tested and reused by the API,
 * the UI (to disable impossible options) and the audit trail.
 */

/** Roles that carry authority over other members. */
export const STAFF_ROLES = [
  "club_owner",
  "club_admin",
  "webmaster",
  "finance_officer",
  "coach",
  "team_manager",
] as const;

/** Roles that describe participation rather than authority. */
export const PARTICIPANT_ROLES = [
  "player",
  "parent",
  "fan",
  "general_member",
] as const;

export type StaffRole = (typeof STAFF_ROLES)[number];
export type ParticipantRole = (typeof PARTICIPANT_ROLES)[number];

/** Age at which a member stops being a junior for role purposes. */
export const ADULT_AGE = 18;

export function isStaffRole(key: string): boolean {
  return (STAFF_ROLES as readonly string[]).includes(key);
}

export function isParticipantRole(key: string): boolean {
  return (PARTICIPANT_ROLES as readonly string[]).includes(key);
}

/** Whole years between `dateOfBirth` and `now`. */
export function ageInYears(dateOfBirth: Date, now: Date = new Date()): number {
  let age = now.getUTCFullYear() - dateOfBirth.getUTCFullYear();
  const monthDiff = now.getUTCMonth() - dateOfBirth.getUTCMonth();
  if (monthDiff < 0 || (monthDiff === 0 && now.getUTCDate() < dateOfBirth.getUTCDate())) {
    age -= 1;
  }
  return age;
}

export function isJunior(dateOfBirth: Date | null, now: Date = new Date()): boolean {
  if (!dateOfBirth) return false;
  return ageInYears(dateOfBirth, now) < ADULT_AGE;
}

export interface RoleConflict {
  /** The role that cannot be held. */
  role: string;
  /** Machine-readable reason, surfaced to the client. */
  reason: "junior_cannot_hold_staff_role";
  message: string;
}

export interface CompatibilityInput {
  /** Every role the membership would hold after the change. */
  roles: string[];
  /** True when the member is under 18 (from their player profile). */
  junior: boolean;
}

export interface CompatibilityResult {
  ok: boolean;
  conflicts: RoleConflict[];
}

/**
 * Check a proposed role set.
 *
 * Allowed: any mix of participant roles, and any mix of staff roles, for an
 * adult. A coach who also plays, a player who is also a parent, an admin who
 * also coaches — all fine.
 *
 * Refused: a junior holding any staff role. A child cannot be a coach,
 * manager, finance officer, webmaster or club admin.
 */
export function checkRoleCompatibility(input: CompatibilityInput): CompatibilityResult {
  const conflicts: RoleConflict[] = [];
  if (input.junior) {
    for (const role of input.roles) {
      if (isStaffRole(role)) {
        conflicts.push({
          role,
          reason: "junior_cannot_hold_staff_role",
          message: `A member under ${ADULT_AGE} cannot hold the ${role.replace(/_/g, " ")} role.`,
        });
      }
    }
  }
  return { ok: conflicts.length === 0, conflicts };
}

/**
 * Roles that may be offered for a member, given their age. Used by the role
 * picker so an impossible option is never presented as available.
 */
export function assignableRolesFor(junior: boolean, allRoles: string[]): string[] {
  if (!junior) return allRoles;
  return allRoles.filter((role) => !isStaffRole(role));
}
