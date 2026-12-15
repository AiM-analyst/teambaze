import { and, eq } from "drizzle-orm";
import { getDb, teams, trainingSessions } from "@teambaze/database";
import { withClubAccess } from "../../../../../lib/club-route";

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
