import { changeFixtureLineup, getDb } from "@teambaze/database";
import { withClubAccess } from "../../../../../../../lib/club-route";
import { readJsonBody } from "../../../../../../../lib/club-write-http";

const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function PATCH(req: Request, { params }: { params: { clubId: string; fixtureId: string } }) {
  return withClubAccess(params.clubId, ["fixtures.view"], async ({ clubId, user }) => {
    const body = await readJsonBody(req);
    if (!body.ok) return body.response;
    const raw = (body.value ?? {}) as Record<string, unknown>;
    const { action, teamId, playerIds } = raw;
    if (typeof teamId !== "string" || !uuid.test(teamId) || !uuid.test(params.fixtureId)) {
      return Response.json({ error: "invalid_request" }, { status: 400 });
    }
    if (action !== "save" && action !== "publish" && action !== "unpublish") {
      return Response.json({ error: "invalid_request" }, { status: 400 });
    }
    if (action === "save" && (
      !Array.isArray(playerIds) || playerIds.length > 11 ||
      playerIds.some((id) => typeof id !== "string" || !uuid.test(id))
    )) return Response.json({ error: "invalid_lineup" }, { status: 400 });

    const result = await changeFixtureLineup(getDb(), {
      clubId, teamId, fixtureId: params.fixtureId, coachId: user.id,
      change: action === "save" ? { action, playerIds: playerIds as string[] } : { action },
    });
    const status = result.ok ? 200 : result.code === "not_found" ? 404 : result.code === "selection_closed" ? 409 : 400;
    return Response.json(result, { status });
  });
}
