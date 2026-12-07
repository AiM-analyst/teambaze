/**
 * GET   /api/clubs/:clubId/teams/:teamId — roster + assignable members
 * PATCH /api/clubs/:clubId/teams/:teamId — rename / re-age / archive a team
 *
 * Authorization: withClubAccess. GET needs `teams.view`, PATCH needs
 * `teams.manage`. The team id is validated against the AUTHORISED clubId, so
 * a team id from another tenant is a 404, never a cross-club read or write.
 */
import {
  getDb,
  getTeamRoster,
  listAssignableTeamMembers,
  updateClubTeam,
} from "@teambaze/database";
import { withClubAccess } from "../../../../../../lib/club-route";
import { invalidFields, readJsonBody } from "../../../../../../lib/club-write-http";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: { clubId: string; teamId: string };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function invalidTeamId(): Response {
  return Response.json(
    { error: "invalid_request", message: "teamId must be a UUID." },
    { status: 400 },
  );
}

export async function GET(_req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["teams.view"], async ({ clubId }) => {
    const teamId = params.teamId?.trim() ?? "";
    if (!UUID_RE.test(teamId)) return invalidTeamId();
    const db = getDb();
    const roster = await getTeamRoster(db, clubId, teamId);
    if (!roster) {
      return Response.json({ error: "not_found", message: "No such team in this club." }, { status: 404 });
    }
    const assignable = await listAssignableTeamMembers(db, clubId, teamId);
    return Response.json({ ok: true, clubId, teamId, roster, assignable });
  });
}

export async function PATCH(req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["teams.manage"], async ({ clubId, user }) => {
    const teamId = params.teamId?.trim() ?? "";
    if (!UUID_RE.test(teamId)) return invalidTeamId();

    const body = await readJsonBody(req);
    if (!body.ok) return body.response;
    const raw = (body.value ?? {}) as Record<string, unknown>;

    const patch: { name?: string; ageGroup?: string | null; status?: string; description?: string | null } = {};
    const errors: Array<{ field: string; message: string }> = [];

    if (raw.name !== undefined) {
      const name = typeof raw.name === "string" ? raw.name.trim().slice(0, 200) : "";
      if (name.length < 2) errors.push({ field: "name", message: "Team name must be at least 2 characters." });
      else patch.name = name;
    }
    if (raw.ageGroup !== undefined) {
      patch.ageGroup = typeof raw.ageGroup === "string" ? raw.ageGroup.trim().slice(0, 64) || null : null;
    }
    if (raw.description !== undefined) {
      patch.description =
        typeof raw.description === "string" ? raw.description.trim().slice(0, 2000) || null : null;
    }
    if (raw.status !== undefined) {
      if (typeof raw.status !== "string") errors.push({ field: "status", message: "status must be a string." });
      else patch.status = raw.status;
    }
    if (errors.length) return invalidFields(errors);
    if (Object.keys(patch).length === 0) {
      return Response.json({ error: "invalid_request", message: "Nothing to update." }, { status: 400 });
    }

    const result = await updateClubTeam(getDb(), {
      clubId,
      teamId,
      actorUserId: user.id,
      patch,
    });
    if (!result.ok) {
      if (result.code === "not_found") {
        return Response.json({ error: "not_found", message: "No such team in this club." }, { status: 404 });
      }
      if (result.code === "duplicate_slug") {
        return Response.json(
          { error: "duplicate_slug", message: "Another team in this club already uses that name." },
          { status: 409 },
        );
      }
      return Response.json({ error: result.code, message: "That status is not valid." }, { status: 400 });
    }
    return Response.json({ ok: true, clubId, teamId });
  });
}
