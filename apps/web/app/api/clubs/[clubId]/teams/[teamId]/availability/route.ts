import { and, asc, eq, inArray, isNull, or } from "drizzle-orm";
import {
  fixtureRsvps,
  fixtures,
  getDb,
  teamMemberships,
  teams,
  users,
} from "@teambaze/database";
import { withClubAccess } from "../../../../../../../lib/club-route";

const UUID_RE = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function GET(_request: Request, { params }: { params: { clubId: string; teamId: string } }) {
  return withClubAccess(params.clubId, ["fixtures.view"], async ({ clubId }) => {
    if (!UUID_RE.test(params.teamId)) return Response.json({ error: "invalid_request" }, { status: 400 });
    const db = getDb();
    const [team] = await db.select({ id: teams.id, name: teams.name }).from(teams)
      .where(and(eq(teams.id, params.teamId), eq(teams.clubId, clubId))).limit(1);
    if (!team) return Response.json({ error: "not_found" }, { status: 404 });

    const players = await db.select({
      userId: teamMemberships.userId,
      firstName: users.firstName,
      lastName: users.lastName,
      displayName: users.displayName,
      email: users.email,
    }).from(teamMemberships)
      .innerJoin(users, eq(users.id, teamMemberships.userId))
      .where(and(
        eq(teamMemberships.clubId, clubId), eq(teamMemberships.teamId, team.id),
        eq(teamMemberships.membershipType, "player"), eq(teamMemberships.status, "active"),
        isNull(teamMemberships.leftAt),
      )).orderBy(asc(users.lastName), asc(users.firstName));

    const fixtureRows = await db.select({
      id: fixtures.id,
      scheduledAt: fixtures.scheduledAt,
      fixtureStatus: fixtures.fixtureStatus,
      opponentName: fixtures.opponentName,
      homeTeamId: fixtures.homeTeamId,
      awayTeamId: fixtures.awayTeamId,
    }).from(fixtures)
      .where(and(
        eq(fixtures.clubId, clubId),
        or(eq(fixtures.homeTeamId, team.id), eq(fixtures.awayTeamId, team.id)),
      )).orderBy(asc(fixtures.scheduledAt));

    const fixtureIds = fixtureRows.map((fixture) => fixture.id);
    const responseRows = fixtureIds.length ? await db.select({
      fixtureId: fixtureRsvps.fixtureId,
      userId: fixtureRsvps.userId,
      response: fixtureRsvps.rsvpStatus,
    }).from(fixtureRsvps).where(and(
      eq(fixtureRsvps.clubId, clubId), inArray(fixtureRsvps.fixtureId, fixtureIds),
    )) : [];
    const responses = new Map(responseRows.map((row) => [`${row.fixtureId}:${row.userId}`, row.response]));
    const playerName = (player: typeof players[number]) => player.displayName?.trim() || [player.firstName, player.lastName].filter(Boolean).join(" ").trim() || player.email;
    const fixtureName = (fixture: typeof fixtureRows[number]) => fixture.opponentName || (fixture.homeTeamId === team.id ? "Home fixture" : "Away fixture");

    return Response.json({
      ok: true,
      clubId,
      team,
      players: players.map((player) => ({ userId: player.userId, name: playerName(player), email: player.email })),
      fixtures: fixtureRows.map((fixture) => ({
        id: fixture.id,
        title: fixtureName(fixture),
        scheduledAt: fixture.scheduledAt,
        status: fixture.fixtureStatus,
        responses: players.map((player) => ({ userId: player.userId, response: responses.get(`${fixture.id}:${player.userId}`) ?? "pending" })),
      })),
    });
  });
}
