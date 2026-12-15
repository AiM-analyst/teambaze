/**
 * GET  /api/clubs/:clubId/fixtures — list fixtures (fixtures.view)
 * POST /api/clubs/:clubId/fixtures — schedule a fixture (fixtures.manage)
 *
 * Team/venue/season ids in the body are verified against the authorised
 * clubId by createClubFixture, so a fixture can never reference another
 * tenant's team.
 */
import { createClubFixture, getDb, listClubFixtures } from "@teambaze/database";
import { withClubAccess } from "../../../../../lib/club-route";
import { invalidFields, readJsonBody } from "../../../../../lib/club-write-http";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: { clubId: string };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function optionalId(value: unknown, field: string, errors: Array<{ field: string; message: string }>): string | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || !UUID_RE.test(value.trim())) {
    errors.push({ field, message: `${field} must be a UUID.` });
    return null;
  }
  return value.trim();
}

export async function GET(_req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["fixtures.view"], async ({ clubId }) => {
    const fixtures = await listClubFixtures(getDb(), clubId);
    return Response.json({ ok: true, clubId, fixtures });
  });
}

export async function POST(req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["fixtures.manage"], async ({ clubId, user }) => {
    const body = await readJsonBody(req);
    if (!body.ok) return body.response;
    const raw = (body.value ?? {}) as Record<string, unknown>;
    const errors: Array<{ field: string; message: string }> = [];

    const homeTeamId = optionalId(raw.homeTeamId, "homeTeamId", errors);
    const awayTeamId = optionalId(raw.awayTeamId, "awayTeamId", errors);
    const opponentName = typeof raw.opponentName === "string" ? raw.opponentName.trim().slice(0, 200) : null;
    if (opponentName && Boolean(homeTeamId) === Boolean(awayTeamId)) {
      errors.push({ field: "opponentName", message: "Select one club team when adding an external opponent." });
    }
    const venueId = optionalId(raw.venueId, "venueId", errors);
    const seasonId = optionalId(raw.seasonId, "seasonId", errors);

    if (homeTeamId && awayTeamId && homeTeamId === awayTeamId) {
      errors.push({ field: "awayTeamId", message: "A team cannot play itself." });
    }
    if (!homeTeamId && !awayTeamId) {
      errors.push({ field: "homeTeamId", message: "Choose at least one team for this fixture." });
    }
    if (raw.scheduledAt !== undefined && raw.scheduledAt !== null && raw.scheduledAt !== "") {
      if (typeof raw.scheduledAt !== "string" || Number.isNaN(new Date(raw.scheduledAt).getTime())) {
        errors.push({ field: "scheduledAt", message: "scheduledAt must be a valid date." });
      }
    }
    if (errors.length) return invalidFields(errors);

    const result = await createClubFixture(getDb(), {
      clubId,
      actorUserId: user.id,
      input: {
        homeTeamId,
        awayTeamId,
        opponentName,
        venueId,
        seasonId,
        scheduledAt: typeof raw.scheduledAt === "string" ? raw.scheduledAt : null,
        fixtureStatus: typeof raw.fixtureStatus === "string" ? raw.fixtureStatus : "scheduled",
        resultSummary: typeof raw.resultSummary === "string" ? raw.resultSummary.slice(0, 2000) : null,
      },
    });
    if (!result.ok) {
      if (result.code === "invalid_team") {
        return Response.json(
          { error: "invalid_team", message: "A selected team, venue or season is not part of this club." },
          { status: 400 },
        );
      }
      return Response.json({ error: result.code, message: "That fixture could not be created." }, { status: 400 });
    }
    return Response.json({ ok: true, clubId, fixtureId: result.fixtureId }, { status: 201 });
  });
}
