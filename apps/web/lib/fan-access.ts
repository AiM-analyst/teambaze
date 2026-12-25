/**
 * Fan access policy.
 *
 * A fan can still exist as a club audience/contact record so admins can target
 * updates, but a fan-only membership is not a TeamBaze workspace account. A
 * person who also has a real club role (player, parent, coach, admin, etc.) is
 * allowed through as normal.
 */

export interface FanAccessMembership {
  membershipType: string;
  roles: readonly string[];
}

/** Fan-only membership guard when the active membership type is available. */
export function isFanOnlyMembership(
  membershipType: string | null | undefined,
  roles: readonly string[],
): boolean {
  return membershipType === "fan" && roles.every((role) => role === "fan");
}

/** True only when every active club membership is public-site-only Fan access. */
export function isFanOnlyAccess(memberships: readonly FanAccessMembership[]): boolean {
  return memberships.length > 0 && memberships.every((membership) =>
    isFanOnlyMembership(membership.membershipType, membership.roles),
  );
}

/** Workspace/layout guard for an already-issued stale session. */
export function isFanOnlyRoles(roles: readonly string[]): boolean {
  return roles.length > 0 && roles.every((role) => role === "fan");
}
