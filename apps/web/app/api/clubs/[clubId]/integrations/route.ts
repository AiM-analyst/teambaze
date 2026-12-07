/**
 * GET /api/clubs/:clubId/integrations — honest configuration status.
 *
 * Returns only booleans and env-var NAMES, never values. Gated on
 * `club.manage` because it describes the club's own setup.
 */
import { withClubAccess } from "../../../../../lib/club-route";
import { allIntegrationStatuses } from "../../../../../lib/integrations";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: { clubId: string };
}

export async function GET(_req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["club.manage"], async ({ clubId }) => {
    return Response.json({ ok: true, clubId, integrations: allIntegrationStatuses() });
  });
}
