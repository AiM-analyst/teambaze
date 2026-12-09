/**
 * Server-only Coach Workspace context.
 *
 * Two independent gates, both enforced server-side on every request:
 *
 * 1. CLUB gate — `getWorkspace()` resolves the active club from the user's
 *    real memberships. The `tb_active_club` cookie is a preference only.
 * 2. ROLE gate — the workspace is for coaching staff. A user who holds no
 *    coaching role is sent to the Club Admin workspace instead, so the
 *    coach screens are never a side door into club administration.
 *
 * Squad-level scoping (which squads a coach may read) happens deeper, in
 * `@teambaze/database`'s coach-management module, which filters every query
 * by both clubId and userId. Nothing here decides that.
 */
import { cache } from "react";
import { getDb, listCoachSquads } from "@teambaze/database";
import { getWorkspace, type Workspace } from "./club-workspace";

/** Roles whose members land in the Coach Workspace. */
export const COACH_WORKSPACE_ROLES = ["coach", "team_manager"] as const;

export interface CoachWorkspace {
  workspace: Workspace;
  /** Squads assigned to this user in the active club. Empty when unassigned. */
  squads: Awaited<ReturnType<typeof listCoachSquads>>;
}

/**
 * Resolves the Coach Workspace, or `null` when the caller may not use it:
 * no session, no active club, or no coaching role in that club.
 */
export const getCoachWorkspace = cache(
  async (): Promise<CoachWorkspace | null> => {
    const workspace = await getWorkspace();
    if (!workspace?.club) return null;

    const hasCoachRole = workspace.roles.some((role) =>
      (COACH_WORKSPACE_ROLES as readonly string[]).includes(role),
    );
    if (!hasCoachRole) return null;

    const squads = await listCoachSquads(
      getDb(),
      workspace.club.id,
      workspace.user.id,
    );

    return { workspace, squads };
  },
);

/** Where a user with no coaching role should be sent instead. */
export const COACH_FALLBACK_ROUTE = "/overview";