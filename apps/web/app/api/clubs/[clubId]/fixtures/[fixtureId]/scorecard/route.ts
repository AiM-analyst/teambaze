import { changeCricketScorecard, getCricketMatch, getDb } from "@teambaze/database";
import { withClubAccess } from "../../../../../../../lib/club-route";
import { readJsonBody } from "../../../../../../../lib/club-write-http";
import { convertPlayCricketMatch, fetchPlayCricketMatch, resolvePlayCricketConnection } from "../../../../../../../lib/play-cricket-scorecard";

export async function PATCH(req: Request, { params }: { params: { clubId: string; fixtureId: string } }) {
  return withClubAccess(params.clubId, ["fixtures.manage"], async ({ clubId, access, user }) => {
    const fixtureId = params.fixtureId;
    if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(fixtureId)) {
      return Response.json({ error: "invalid_request" }, { status: 400 });
    }
    const parsed = await readJsonBody(req);
    if (!parsed.ok) return parsed.response;
    const body = parsed.value as { action?: unknown; scorecard?: unknown; matchId?: unknown } | null;
    const db = getDb();
    const scope = { clubId, fixtureId, actorId: user.id };
    if (body?.action === "import" && typeof body.matchId === "string" && /^\d{1,15}$/.test(body.matchId)) {
      if (!access.permissions.has("club.manage")) return Response.json({ error: "forbidden" }, { status: 403 });
      const connection = await resolvePlayCricketConnection(clubId);
      if (!connection) return Response.json({ error: "provider_unconfigured" }, { status: 409 });
      const match = await getCricketMatch(db, clubId, fixtureId);
      if (!match) return Response.json({ error: "not_found" }, { status: 404 });
      try {
        const raw = await fetchPlayCricketMatch(connection, body.matchId);
        const imported = convertPlayCricketMatch(raw, body.matchId, connection.siteId, match);
        if (!imported.ok) return Response.json({ error: imported.code }, { status: 422 });
        const result = await changeCricketScorecard(db, {
          ...scope, change: { action: "import", externalId: body.matchId, scorecard: imported.scorecard },
        });
        return Response.json(result.ok ? { ...result, sides: imported.sides } : { error: result.code }, { status: result.ok ? 200 : 400 });
      } catch {
        return Response.json({ error: "provider_unreachable" }, { status: 502 });
      }
    }
    if (body?.action !== "save" && body?.action !== "publish") return Response.json({ error: "invalid_request" }, { status: 400 });
    // Club staff publish official scores. Squad-scoped staff use their Coach Match Centre.
    if (!access.permissions.has("club.manage")) return Response.json({ error: "forbidden" }, { status: 403 });
    const change = body.action === "save" ? { action: "save" as const, scorecard: body.scorecard } : { action: "publish" as const };
    const result = await changeCricketScorecard(db, { ...scope, change });
    return Response.json(result.ok ? result : { error: result.code }, { status: result.ok ? 200 : result.code === "not_found" ? 404 : 422 });
  });
}
