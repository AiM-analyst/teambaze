/**
 * Server-only Player Portal context.
 *
 * Every signed-in user with an active club can view their OWN player data —
 * membership, profile, fixtures, training, attendance and invoices. There is
 * no role gate here because the data layer (getPlayerPortalSummary) filters
 * every query by the caller's own userId: a coach or admin simply sees their
 * own player record, never anyone else's.
 *
 * The `tb_active_club` cookie is a preference only; `getWorkspace()` resolves
 * the active club from real memberships.
 */
import { cache } from "react";
import { getWorkspace, type Workspace } from "./club-workspace";

export interface PlayerPortalContext {
  workspace: Workspace;
}

/** Resolves the Player Portal context, or `null` with no session or no club. */
export const getPlayerPortal = cache(
  async (): Promise<PlayerPortalContext | null> => {
    const workspace = await getWorkspace();
    if (!workspace?.club) return null;
    return { workspace };
  },
);
