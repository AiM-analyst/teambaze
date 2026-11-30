/**
 * GET   /api/clubs/:clubId/settings — read club operational settings.
 * PATCH /api/clubs/:clubId/settings — partially update them.
 *
 * NOTE ON SCHEMA: there is no club_settings table. "Settings" is a field
 * grouping over the same `clubs` row as the profile (timezone, currency,
 * primary_sport_id). This route exists so those fields get a stable path
 * and a permission boundary of their own, and so a future settings table
 * has one place to move behind.
 *
 * Authorization contract (withClubAccess → requireClubAccess):
 * 1. authenticated (401) 2. ACTIVE membership (403)
 * 3. `club.view` read / `club.manage` write (403)
 * 4. queries filtered by the authorised clubId from context
 */
import { and, eq } from "drizzle-orm";
import { clubs, getDb, sports, type NewClub } from "@teambaze/database";
import { withClubAccess } from "../../../../../lib/club-route";
import { serialiseSettings, validateClubPatch } from "../../../../../lib/club-config";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: { clubId: string };
}

const NOT_FOUND = () =>
  Response.json({ error: "not_found", message: "Club not found." }, { status: 404 });

const invalid = (field: string, message: string) =>
  Response.json(
    { error: "invalid_request", message: "One or more fields are not valid.", fields: [{ field, message }] },
    { status: 400 },
  );

export async function GET(_req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["club.view"], async ({ clubId }) => {
    const [row] = await getDb()
      .select({ club: clubs, sportName: sports.name })
      .from(clubs)
      .leftJoin(sports, eq(sports.id, clubs.primarySportId))
      .where(eq(clubs.id, clubId))
      .limit(1);
    if (!row) return NOT_FOUND();

    return Response.json({
      ok: true,
      clubId,
      settings: { ...serialiseSettings(row.club), primarySportName: row.sportName ?? null },
    });
  });
}

export async function PATCH(req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["club.manage"], async ({ clubId }) => {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return Response.json(
        { error: "invalid_request", message: "Request body must be valid JSON." },
        { status: 400 },
      );
    }

    const parsed = validateClubPatch("settings", body);
    if (!parsed.ok) {
      return Response.json(
        { error: "invalid_request", message: "One or more fields are not valid.", fields: parsed.errors },
        { status: 400 },
      );
    }

    // The sport catalogue is global reference data, not club data. A
    // well-formed UUID that matches no active sport is a client error, not
    // a foreign-key crash at the database.
    const sportId = parsed.values.primarySportId;
    if (typeof sportId === "string") {
      const [sport] = await getDb()
        .select({ id: sports.id })
        .from(sports)
        .where(and(eq(sports.id, sportId), eq(sports.active, true)))
        .limit(1);
      if (!sport) return invalid("primarySportId", "Primary sport must be an active sport.");
    }

    const patch = { ...parsed.values, updatedAt: new Date() } as Partial<NewClub>;
    const [row] = await getDb()
      .update(clubs)
      .set(patch)
      .where(eq(clubs.id, clubId))
      .returning();
    if (!row) return NOT_FOUND();

    return Response.json({
      ok: true,
      clubId,
      settings: serialiseSettings(row),
    });
  });
}
