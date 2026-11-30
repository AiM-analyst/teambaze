/**
 * GET /api/clubs/:clubId/teams — list teams in a club (club-scoped read).
 *
 * Authorization contract (enforced by withClubAccess → requireClubAccess):
 * 1. authenticated user (401 otherwise)
 * 2. ACTIVE membership in :clubId (403 otherwise — the path param is only
 *    a lookup key, never proof of access)
 * 3. `teams.view` permission (403 otherwise)
 * 4. rows filtered by the authorised clubId (never another club's data)
 */
import { and, eq } from "drizzle-orm";
import { getDb, teams } from "@teambaze/database";
import { withClubAccess } from "../../../../../lib/club-route";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: { clubId: string };
}

export async function GET(_req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["teams.view"], async ({ clubId }) => {
    const rows = await getDb()
      .select({
        id: teams.id,
        name: teams.name,
        slug: teams.slug,
        ageGroup: teams.ageGroup,
        status: teams.status,
      })
      .from(teams)
      .where(and(eq(teams.clubId, clubId), eq(teams.status, "active")))
      .orderBy(teams.name);

    return Response.json({ ok: true, clubId, teams: rows });
  });
}
