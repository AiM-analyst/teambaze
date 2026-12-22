/**
 * PATCH /api/clubs/:clubId/fixtures/:fixtureId — reschedule, record a result
 * or change status. Gated on `fixtures.manage`; the fixture id is validated
 * against the authorised clubId.
 */
import { deleteClubFixture, getDb, updateClubFixture } from "@teambaze/database";
import { withClubAccess } from "../../../../../../lib/club-route";
import { readJsonBody } from "../../../../../../lib/club-write-http";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: { clubId: string; fixtureId: string };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PATCH(req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["fixtures.manage"], async ({ clubId, user }) => {
    const fixtureId = params.fixtureId?.trim() ?? "";
    if (!UUID_RE.test(fixtureId)) {
      return Response.json({ error: "invalid_request", message: "fixtureId must be a UUID." }, { status: 400 });
    }
    const body = await readJsonBody(req);
    if (!body.ok) return body.response;
    const raw = (body.value ?? {}) as Record<string, unknown>;

    const input: Record<string, unknown> = {};
    if (raw.opponentName === null || typeof raw.opponentName === "string") input.opponentName = raw.opponentName;
    if (raw.scheduledAt !== undefined) input.scheduledAt = raw.scheduledAt;
    if (raw.fixtureStatus !== undefined) input.fixtureStatus = raw.fixtureStatus;
    if (raw.homeScore !== undefined) {
      input.homeScore = typeof raw.homeScore === "string" ? raw.homeScore.slice(0, 32) || null : null;
    }
    if (raw.awayScore !== undefined) {
      input.awayScore = typeof raw.awayScore === "string" ? raw.awayScore.slice(0, 32) || null : null;
    }
    if (raw.resultSummary !== undefined) {
      input.resultSummary =
        typeof raw.resultSummary === "string" ? raw.resultSummary.slice(0, 2000) || null : null;
    }
    if (Object.keys(input).length === 0) {
      return Response.json({ error: "invalid_request", message: "Nothing to update." }, { status: 400 });
    }

    const result = await updateClubFixture(getDb(), {
      clubId,
      fixtureId,
      actorUserId: user.id,
      input: input as Parameters<typeof updateClubFixture>[1]["input"],
    });
    if (!result.ok) {
      if (result.code === "not_found") {
        return Response.json({ error: "not_found", message: "No such fixture in this club." }, { status: 404 });
      }
      return Response.json({ error: result.code, message: "That update is not valid." }, { status: 400 });
    }
    return Response.json({ ok: true, clubId, fixtureId });
  });
}

export async function DELETE(_req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["fixtures.manage"], async ({ clubId, user }) => {
    const fixtureId = params.fixtureId?.trim() ?? "";
    if (!UUID_RE.test(fixtureId)) {
      return Response.json({ error: "invalid_request", message: "fixtureId must be a UUID." }, { status: 400 });
    }
    const result = await deleteClubFixture(getDb(), { clubId, fixtureId, actorUserId: user.id });
    if (!result.ok) {
      return Response.json({ error: result.code, message: "No such fixture in this club." }, { status: 404 });
    }
    return Response.json({ ok: true, clubId, fixtureId });
  });
}
