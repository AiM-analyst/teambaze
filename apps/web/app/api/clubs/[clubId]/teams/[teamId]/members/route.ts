/**
 * POST   /api/clubs/:clubId/teams/:teamId/members — add a club member to a squad
 * DELETE /api/clubs/:clubId/teams/:teamId/members — remove them (row is closed)
 *
 * Gated on `teams.manage`. The person must hold an ACTIVE membership in the
 * authorised club; assignTeamMember refuses anyone else, so a userId from
 * another tenant cannot be pushed onto this roster.
 */
import { assignTeamMember, getDb, removeTeamMember } from "@teambaze/database";
import { withClubAccess } from "../../../../../../../lib/club-route";
import { invalidFields, readJsonBody } from "../../../../../../../lib/club-write-http";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: { clubId: string; teamId: string };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["teams.manage"], async ({ clubId, user }) => {
    const teamId = params.teamId?.trim() ?? "";
    if (!UUID_RE.test(teamId)) {
      return Response.json({ error: "invalid_request", message: "teamId must be a UUID." }, { status: 400 });
    }
    const body = await readJsonBody(req);
    if (!body.ok) return body.response;
    const raw = (body.value ?? {}) as Record<string, unknown>;

    const userId = typeof raw.userId === "string" ? raw.userId.trim() : "";
    if (!UUID_RE.test(userId)) {
      return invalidFields([{ field: "userId", message: "userId must be a UUID." }]);
    }
    const membershipType = typeof raw.membershipType === "string" ? raw.membershipType : "player";
    const jerseyNumber =
      typeof raw.jerseyNumber === "number" && Number.isInteger(raw.jerseyNumber) && raw.jerseyNumber > 0
        ? raw.jerseyNumber
        : null;

    const result = await assignTeamMember(getDb(), {
      clubId,
      teamId,
      userId,
      membershipType,
      jerseyNumber,
      actorUserId: user.id,
    });
    if (!result.ok) {
      if (result.code === "not_found") {
        return Response.json({ error: "not_found", message: "No such team in this club." }, { status: 404 });
      }
      if (result.code === "not_a_club_member") {
        return Response.json(
          {
            error: "not_a_club_member",
            message: "That person does not hold an active membership in this club.",
          },
          { status: 400 },
        );
      }
      return Response.json(
        { error: "invalid_type", message: "That squad role is not valid." },
        { status: 400 },
      );
    }
    return Response.json({ ok: true, clubId, teamId, teamMembershipId: result.teamMembershipId }, { status: 201 });
  });
}

export async function DELETE(req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["teams.manage"], async ({ clubId, user }) => {
    const teamId = params.teamId?.trim() ?? "";
    if (!UUID_RE.test(teamId)) {
      return Response.json({ error: "invalid_request", message: "teamId must be a UUID." }, { status: 400 });
    }
    const userId = new URL(req.url).searchParams.get("userId")?.trim() ?? "";
    if (!UUID_RE.test(userId)) {
      return invalidFields([{ field: "userId", message: "userId must be a UUID." }]);
    }
    const result = await removeTeamMember(getDb(), { clubId, teamId, userId, actorUserId: user.id });
    if (!result.ok) {
      return Response.json(
        { error: "not_found", message: "That person is not on this team's active roster." },
        { status: 404 },
      );
    }
    return Response.json({ ok: true, clubId, teamId, userId });
  });
}
