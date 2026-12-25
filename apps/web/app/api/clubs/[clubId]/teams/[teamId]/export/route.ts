import { and, eq, inArray } from "drizzle-orm";
import {
  fixtureRsvps,
  getDb,
  getTeamRoster,
  listClubFixtures,
  teams,
  trainingSessions,
} from "@teambaze/database";
import { withClubAccess } from "../../../../../../../lib/club-route";

const UUID_RE = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function csv(value: unknown): string {
  const text = value == null ? "" : String(value);
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export async function GET(request: Request, { params }: { params: { clubId: string; teamId: string } }) {
  return withClubAccess(params.clubId, ["teams.manage"], async ({ clubId }) => {
    if (!UUID_RE.test(params.teamId)) return Response.json({ error: "invalid_request" }, { status: 400 });
    const db = getDb();
    const [team] = await db.select({ id: teams.id, name: teams.name, ageGroup: teams.ageGroup, status: teams.status, description: teams.description, slug: teams.slug })
      .from(teams).where(and(eq(teams.id, params.teamId), eq(teams.clubId, clubId))).limit(1);
    if (!team) return Response.json({ error: "not_found" }, { status: 404 });

    const [roster, sessions, allFixtures] = await Promise.all([
      getTeamRoster(db, clubId, team.id),
      db.select({ id: trainingSessions.id, title: trainingSessions.title, startsAt: trainingSessions.startsAt, endsAt: trainingSessions.endsAt, status: trainingSessions.sessionStatus, description: trainingSessions.description })
        .from(trainingSessions).where(and(eq(trainingSessions.clubId, clubId), eq(trainingSessions.teamId, team.id))),
      listClubFixtures(db, clubId),
    ]);
    const fixtures = allFixtures.filter((fixture) => fixture.homeTeamId === team.id || fixture.awayTeamId === team.id);
    const fixtureIds = fixtures.map((fixture) => fixture.id);
    const rsvps = fixtureIds.length ? await db.select({ fixtureId: fixtureRsvps.fixtureId, userId: fixtureRsvps.userId, response: fixtureRsvps.rsvpStatus })
      .from(fixtureRsvps).where(and(eq(fixtureRsvps.clubId, clubId), inArray(fixtureRsvps.fixtureId, fixtureIds))) : [];
    const payload = {
      exportedAt: new Date().toISOString(),
      team,
      roster: roster ?? [],
      fixtures,
      training: sessions,
      availability: rsvps,
    };
    const format = new URL(request.url).searchParams.get("format")?.toLowerCase() ?? "csv";
    if (format === "json") {
      return new Response(JSON.stringify(payload, null, 2), {
        headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="${team.slug || "team"}-export.json"` },
      });
    }

    const lines = [
      ["section", "id", "name", "email", "role", "date", "status", "opponent", "response", "details"].map(csv).join(","),
      ["team", team.id, team.name, "", "", "", team.status, "", "", [team.ageGroup, team.description].filter(Boolean).join(" · ")].map(csv).join(","),
      ...(roster ?? []).map((member) => ["roster", member.userId, member.name, member.email, member.membershipType, member.joinedAt, "active", "", "", member.jerseyNumber ? `#${member.jerseyNumber}` : ""].map(csv).join(",")),
      ...fixtures.map((fixture) => ["fixture", fixture.id, fixture.homeTeamName ?? "", "", "", fixture.scheduledAt?.toISOString() ?? "", fixture.fixtureStatus, fixture.awayTeamName ?? fixture.opponentName ?? "", "", [fixture.homeScore, fixture.awayScore, fixture.resultSummary].filter(Boolean).join(" · ")].map(csv).join(",")),
      ...sessions.map((session) => ["training", session.id, session.title, "", "", session.startsAt.toISOString(), session.status, "", "", session.description ?? ""].map(csv).join(",")),
      ...rsvps.map((rsvp) => ["availability", rsvp.fixtureId, "", rsvp.userId, "", "", "", "", rsvp.response, ""].map(csv).join(",")),
    ];
    return new Response(`${lines.join("\n")}\n`, {
      headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${team.slug || "team"}-export.csv"` },
    });
  });
}
