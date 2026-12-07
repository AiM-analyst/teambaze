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
import { and, eq, sql } from "drizzle-orm";
import { createClubTeam, getDb, updateClubDraft, teams } from "@teambaze/database";
import { withClubAccess } from "../../../../../lib/club-route";
import { validateTeamCreate } from "../../../../../lib/onboarding-validation";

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

/** Create the first real cricket team during onboarding and later team management. */
export async function POST(req: Request, { params }: RouteParams): Promise<Response> {
 return withClubAccess(params.clubId, ["teams.manage"], async ({ clubId, user }) => {
 let body: unknown;
 try { body = await req.json(); } catch { return Response.json({ error: "invalid_request" }, { status: 400 }); }
 const parsed = validateTeamCreate(body);
 if (!parsed.ok) return Response.json({ error: "invalid_request", fields: parsed.errors }, { status: 400 });
 const db = getDb();
 const sportRows = (await db.execute(sql`select id from sports where slug = ${"cricket"} limit 1`)) as unknown as Array<{ id: string }>;
 const existing = await db.select({ id: teams.id }).from(teams).where(and(eq(teams.clubId, clubId), eq(teams.slug, parsed.value.slug))).limit(1);
 if (existing.length) return Response.json({ error: "duplicate_slug", message: "A team with this slug already exists." }, { status: 409 });
 const team = await createClubTeam(db, {
 clubId,
 userId: user.id,
 name: parsed.value.name,
 slug: parsed.value.slug,
 ageGroup: parsed.value.ageGroup,
 sportId: sportRows[0]?.id ?? null,
 });
 await updateClubDraft(db, clubId, { teams: { lastCreated: team.id } });
 return Response.json({ ok: true, clubId, team }, { status: 201 });
 });
}
