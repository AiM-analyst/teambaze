/**
 * @teambaze/permissions — roles, permissions, and tenant scoping.
 *
 * Every request must validate:
 *  1. the authenticated user
 *  2. the active club
 *  3. the user's membership in that club
 *  4. the permissions required for the requested action
 *
 * Never rely on frontend checks alone.
 */
import type { ClubId, ClubRole, UserId } from "@teambaze/shared-types";

export interface AuthContext {
  userId: UserId;
  activeClubId: ClubId;
  roles: ClubRole[];
}

/** Phase 2: implement real checks against club_memberships. */
export function requirePermission(
  _ctx: AuthContext,
  _permission: string,
): void {
  throw new Error("not implemented — Phase 2: tenant isolation");
}
