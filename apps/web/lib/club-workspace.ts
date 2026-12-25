/**
 * Server-only resolution of the authenticated workspace.
 *
 * The cookie `tb_active_club` is a *preference*, never an authorisation: the
 * chosen club is looked up among the user's ACTIVE memberships, then the
 * membership, roles and deny-wins permissions are resolved again from the
 * database on every request. A stale or foreign cookie falls back to the
 * user's first active club; it can never grant cross-tenant access.
 */
import { cache } from "react";
import { cookies } from "next/headers";
import {
  getDb,
  getUserClubs,
  getWorkspaceRoleNames,
  requireActiveMembership,
  resolvePermissions,
} from "@teambaze/database";
import { getCurrentUser } from "./auth";
import { displayName } from "./club-workspace-format.js";

export const ACTIVE_CLUB_COOKIE = "tb_active_club";

export interface WorkspaceClub {
  id: string;
  name: string;
  slug: string;
  logoUrl: string | null;
  primaryColour: string | null;
  secondaryColour: string | null;
  membershipId: string;
}

export interface Workspace {
  user: {
    id: string;
    name: string;
    email: string;
    profileImageUrl: string | null;
  };
  clubs: WorkspaceClub[];
  club: WorkspaceClub | null;
  membershipType: string | null;
  roles: string[];
  permissions: string[];
}

/** Could not resolve a user: the caller redirects to sign-in. */
export const getWorkspace = cache(async (): Promise<Workspace | null> => {
  const session = await getCurrentUser();
  if (!session) return null;

  const db = getDb();
  const clubs = await getUserClubs(db, session.user.id);
  const base: Workspace = {
    user: {
      id: session.user.id,
      name: displayName(session.user),
      email: session.user.email,
      profileImageUrl: session.user.profileImageUrl,
    },
    clubs,
    club: null,
    membershipType: null,
    roles: [],
    permissions: [],
  };
  if (clubs.length === 0) return base;

  const preferred = cookies().get(ACTIVE_CLUB_COOKIE)?.value ?? "";
  const club = clubs.find((c) => c.id === preferred) ?? clubs[0];
  const membership = await requireActiveMembership(db, {
    userId: session.user.id,
    clubId: club.id,
  });
  const [roles, permissionSet] = await Promise.all([
    getWorkspaceRoleNames(db, membership.id),
    resolvePermissions(db, membership.id),
  ]);

  return {
    ...base,
    club,
    membershipType: membership.membershipType,
    roles,
    permissions: [...permissionSet],
  };
});

export {
  activityLabel,
  displayName,
  formatCount,
  formatDate,
  formatRelativeDay,
  initials,
  metricCards,
  roleLabel,
} from "./club-workspace-format.js";
