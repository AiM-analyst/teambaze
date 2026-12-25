import { and, asc, eq } from "drizzle-orm";
import { getDb, teams, trainingSessions } from "@teambaze/database";
import { withClubAccess } from "../../../../../lib/club-route";

export async function GET(request: Request, { params }: { params: { clubId: string } }) {
  return withClubAccess(params.clubId, ["fixtures.view"], async ({ clubId }) => {
    const teamId = new URL(request.url).searchParams.get("teamId")?.trim() || null;
    const rows = await getDb().select().from(trainingSessions)
      .where(and(eq(trainingSessions.clubId, clubId), teamId ? eq(trainingSessions.teamId, teamId) : undefined))
      .orderBy(asc(trainingSessions.startsAt));
    return Response.json({ ok: true, clubId, sessions: rows });
  });
}

export async function POST(request: Request, { params }: { params: { clubId: string } }) {
  return withClubAccess(params.clubId, ["training.manage"], async ({ clubId }) => {
    const input = await request.json().catch(() => null);
    const title = typeof input?.name === "string" ? input.name.trim() : "";
    const startsAt = new Date(typeof input?.start === "string" ? input.start : NaN);
    const endsAt = new Date(typeof input?.end === "string" ? input.end : NaN);
    const teamId = input?.teamId || null;
    if (!title || title.length > 200 || !Number.isFinite(startsAt.getTime()) || !Number.isFinite(endsAt.getTime()) ||
        endsAt <= startsAt || (teamId !== null && (typeof teamId !== "string" ||
        !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(teamId)))) {
      return Response.json({ error: "invalid_request" }, { status: 400 });
    }
    const db = getDb();
    if (teamId) {
      const [team] = await db.select({ id: teams.id }).from(teams)
        .where(and(eq(teams.id, teamId), eq(teams.clubId, clubId))).limit(1);
      if (!team) return Response.json({ error: "invalid_team" }, { status: 400 });
    }
    const [session] = await db.insert(trainingSessions).values({ clubId, teamId, title, startsAt, endsAt })
      .returning({ id: trainingSessions.id });
    return Response.json({ ok: true, id: session.id }, { status: 201 });
  });
}

export async function PATCH(request: Request, { params }: { params: { clubId: string } }) {
  return withClubAccess(params.clubId, ["training.manage"], async ({ clubId }) => {
    const input = await request.json().catch(() => null);
    const sessionId = typeof input?.sessionId === "string" ? input.sessionId.trim() : "";
    const startsAt = new Date(typeof input?.start === "string" ? input.start : NaN);
    const endsAt = input?.end === null || input?.end === undefined ? null : new Date(typeof input.end === "string" ? input.end : NaN);
    if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(sessionId) || !Number.isFinite(startsAt.getTime()) || (endsAt && !Number.isFinite(endsAt.getTime())) || (endsAt && endsAt <= startsAt)) {
      return Response.json({ error: "invalid_request", message: "A valid session id and date range are required." }, { status: 400 });
    }
    const [updated] = await getDb().update(trainingSessions).set({ startsAt, endsAt }).where(and(eq(trainingSessions.id, sessionId), eq(trainingSessions.clubId, clubId))).returning({ id: trainingSessions.id });
    if (!updated) return Response.json({ error: "not_found", message: "Training session not found." }, { status: 404 });
    return Response.json({ ok: true, id: updated.id });
  });
}
