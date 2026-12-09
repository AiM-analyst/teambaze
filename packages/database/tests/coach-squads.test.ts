import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { and, eq } from "drizzle-orm";
import {
  addMembership,
  createClub,
  createUser,
  isDbAvailable,
  testDb,
  truncateAll,
} from "./helpers.js";
import {
  getCoachDashboard,
  getCoachFixture,
  getCoachPlayerDetail,
  getCoachReports,
  getCoachSessionRoll,
  getCoachSquadRoster,
  isCoachOfSquad,
  listCoachAttendance,
  listCoachFixtures,
  listCoachResults,
  listCoachSquads,
  listCoachTraining,
} from "../src/coach-management.js";

const maybe = isDbAvailable() ? describe : describe.skip;
const DAY = 86_400_000;

/**
 * Coach workspace scope tests.
 *
 * The rule under test: a coach sees ONLY the squads the Club Admin assigned
 * them, inside their own club. These tests try every obvious way to widen
 * that scope — another club, another squad, a player-only membership, a
 * closed membership — and assert nothing leaks.
 */
maybe("coach squad scoping", () => {
  const { db, client, schema } = testDb();
  let clubA = "";
  let clubB = "";
  let coach = "";
  let player = "";
  let squadA1 = "";
  let squadA2 = "";
  let squadB1 = "";

  beforeAll(async () => {
    await truncateAll(client);

    clubA = await createClub(db, "coach-club-a");
    clubB = await createClub(db, "coach-club-b");

    coach = await createUser(db, "coach@a.test");
    player = await createUser(db, "player@a.test");
    await addMembership(db, clubA, coach, "active");
    await addMembership(db, clubA, player, "active");

    squadA1 = crypto.randomUUID();
    squadA2 = crypto.randomUUID();
    squadB1 = crypto.randomUUID();
    await db.insert(schema.teams).values([
      { id: squadA1, clubId: clubA, name: "1st XI", slug: "1st-xi" },
      { id: squadA2, clubId: clubA, name: "U19 Academy", slug: "u19" },
      { id: squadB1, clubId: clubB, name: "B XI", slug: "b-xi" },
    ]);

    // Club Admin assigns the coach: two squads in club A, one in club B.
    await db.insert(schema.teamMemberships).values([
      {
        id: crypto.randomUUID(),
        clubId: clubA,
        teamId: squadA1,
        userId: coach,
        membershipType: "coach",
        status: "active" as const,
      },
      {
        id: crypto.randomUUID(),
        clubId: clubA,
        teamId: squadA2,
        userId: coach,
        membershipType: "coach",
        status: "active" as const,
      },
      {
        id: crypto.randomUUID(),
        clubId: clubB,
        teamId: squadB1,
        userId: coach,
        membershipType: "coach",
        status: "active" as const,
      },
    ]);

    // Three real players on squad A1.
    const squadPlayers = [
      player,
      await createUser(db, "p2@a.test"),
      await createUser(db, "p3@a.test"),
    ];
    await db.insert(schema.teamMemberships).values(
      squadPlayers.map((userId) => ({
        id: crypto.randomUUID(),
        clubId: clubA,
        teamId: squadA1,
        userId,
        membershipType: "player",
        status: "active" as const,
      })),
    );
  });

  afterAll(async () => {
    await client.end({ timeout: 5 });
  });

  it("lists only the squads assigned to this coach, in this club", async () => {
    const squads = await listCoachSquads(db, clubA, coach);
    expect(squads.map((s) => s.name).sort()).toEqual(["1st XI", "U19 Academy"]);
    expect(squads.every((s) => s.teamId !== squadB1)).toBe(true);
  });

  it("counts players per squad from real roster rows", async () => {
    const squads = await listCoachSquads(db, clubA, coach);
    expect(squads.find((s) => s.teamId === squadA1)?.playerCount).toBe(3);
    expect(squads.find((s) => s.teamId === squadA2)?.playerCount).toBe(0);
  });

  it("a coach cannot read a squad they are not assigned to", async () => {
    expect(await isCoachOfSquad(db, clubA, coach, squadB1)).toBe(false);
    expect(await getCoachSquadRoster(db, clubA, coach, squadB1)).toBeNull();
  });

  it("a squad in another club is only visible under that club", async () => {
    expect((await listCoachSquads(db, clubB, coach)).map((s) => s.name)).toEqual(["B XI"]);
    expect((await listCoachSquads(db, clubA, coach)).some((s) => s.teamId === squadB1)).toBe(false);
  });

  it("a member who is not a coach sees no squads", async () => {
    expect(await listCoachSquads(db, clubA, player)).toEqual([]);
    expect(await isCoachOfSquad(db, clubA, player, squadA1)).toBe(false);
    expect(await getCoachSquadRoster(db, clubA, player, squadA1)).toBeNull();
  });

  it("roster is readable only for an assigned squad", async () => {
    const roster = await getCoachSquadRoster(db, clubA, coach, squadA1);
    // Three players plus the coach's own membership on this squad.
    expect(roster?.length).toBe(4);
    expect(roster?.filter((entry) => entry.membershipType === "player").length).toBe(3);
    expect(roster?.filter((entry) => entry.membershipType === "coach").length).toBe(1);
  });

  it("a closed membership loses coaching access immediately", async () => {
    await db
      .update(schema.teamMemberships)
      .set({ status: "left", leftAt: new Date() })
      .where(
        and(
          eq(schema.teamMemberships.teamId, squadA2),
          eq(schema.teamMemberships.userId, coach),
        ),
      );

    expect(await isCoachOfSquad(db, clubA, coach, squadA2)).toBe(false);
    expect((await listCoachSquads(db, clubA, coach)).map((s) => s.name)).toEqual(["1st XI"]);

    // Restore so later assertions in this file see the assigned state.
    await db
      .update(schema.teamMemberships)
      .set({ status: "active", leftAt: null })
      .where(
        and(
          eq(schema.teamMemberships.teamId, squadA2),
          eq(schema.teamMemberships.userId, coach),
        ),
      );
    expect(await isCoachOfSquad(db, clubA, coach, squadA2)).toBe(true);
  });
});

maybe("coach fixtures, training and attendance", () => {
  const { db, client, schema } = testDb();
  let club = "";
  let coach = "";
  let squad = "";
  let otherSquad = "";
  let fixtureId = "";
  let venueId = "";

  beforeAll(async () => {
    await truncateAll(client);

    club = await createClub(db, "coach-ops-club");
    coach = await createUser(db, "ops.coach@c.test");
    await addMembership(db, club, coach, "active");

    squad = crypto.randomUUID();
    otherSquad = crypto.randomUUID();
    await db.insert(schema.teams).values([
      { id: squad, clubId: club, name: "1st XI", slug: "ops-1st-xi" },
      { id: otherSquad, clubId: club, name: "2nd XI", slug: "ops-2nd-xi" },
    ]);
    await db.insert(schema.teamMemberships).values({
      id: crypto.randomUUID(),
      clubId: club,
      teamId: squad,
      userId: coach,
      membershipType: "coach",
      status: "active",
    });

    venueId = crypto.randomUUID();
    await db.insert(schema.venues).values({ id: venueId, clubId: club, name: "Home Ground" });

    fixtureId = crypto.randomUUID();
    await db.insert(schema.fixtures).values([
      {
        id: fixtureId,
        clubId: club,
        homeTeamId: squad,
        awayTeamId: otherSquad,
        venueId,
        scheduledAt: new Date(Date.now() + DAY),
        fixtureStatus: "scheduled",
      },
      {
        // Same club, but neither side is a squad this coach is assigned to.
        id: crypto.randomUUID(),
        clubId: club,
        homeTeamId: otherSquad,
        awayTeamId: otherSquad,
        venueId,
        scheduledAt: new Date(Date.now() + 2 * DAY),
        fixtureStatus: "scheduled",
      },
    ]);

    await db.insert(schema.trainingSessions).values([
      {
        id: crypto.randomUUID(),
        clubId: club,
        teamId: squad,
        title: "Net session",
        startsAt: new Date(Date.now() + 3 * DAY),
        sessionStatus: "scheduled",
      },
      {
        id: crypto.randomUUID(),
        clubId: club,
        teamId: otherSquad,
        title: "Not your squad",
        startsAt: new Date(Date.now() + 3 * DAY),
        sessionStatus: "scheduled",
      },
    ]);
  });

  afterAll(async () => {
    await client.end({ timeout: 5 });
  });

  it("lists only fixtures involving an assigned squad", async () => {
    const rows = await listCoachFixtures(db, club, coach, { upcoming: true });
    expect(rows.map((r) => r.id)).toEqual([fixtureId]);
    expect(rows[0]?.squadId).toBe(squad);
    expect(rows[0]?.homeTeamName).toBe("1st XI");
    expect(rows[0]?.venueName).toBe("Home Ground");
  });

  it("lists only training sessions for assigned squads", async () => {
    const rows = await listCoachTraining(db, club, coach, { upcoming: true });
    expect(rows.map((r) => r.title)).toEqual(["Net session"]);
    expect(rows[0]?.teamName).toBe("1st XI");
  });

  it("reports a null attendance rate when nobody is marked, never 0%", async () => {
    const sessionId = crypto.randomUUID();
    await db.insert(schema.trainingSessions).values({
      id: sessionId,
      clubId: club,
      teamId: squad,
      title: "Completed session",
      startsAt: new Date(Date.now() - DAY),
      sessionStatus: "completed",
    });

    const unmarked = (await listCoachAttendance(db, club, coach)).find(
      (r) => r.sessionId === sessionId,
    );
    expect(unmarked?.total).toBe(0);
    expect(unmarked?.attendanceRate).toBeNull();

    const absentPlayer = await createUser(db, "absent@c.test");
    await db.insert(schema.attendanceRecords).values([
      {
        id: crypto.randomUUID(),
        clubId: club,
        sessionId,
        userId: coach,
        attendanceStatus: "present",
      },
      {
        id: crypto.randomUUID(),
        clubId: club,
        sessionId,
        userId: absentPlayer,
        attendanceStatus: "absent",
      },
    ]);

    const roll = (await listCoachAttendance(db, club, coach)).find(
      (r) => r.sessionId === sessionId,
    );
    expect(roll?.present).toBe(1);
    expect(roll?.absent).toBe(1);
    expect(roll?.attendanceRate).toBe(50);
  });

  it("results include only played fixtures", async () => {
    expect(await listCoachResults(db, club, coach)).toEqual([]);

    await db
      .update(schema.fixtures)
      .set({ fixtureStatus: "completed" })
      .where(eq(schema.fixtures.id, fixtureId));

    const results = await listCoachResults(db, club, coach);
    expect(results.map((r) => r.id)).toEqual([fixtureId]);
    expect(results[0]?.fixtureStatus).toBe("completed");
  });

  it("dashboard aggregates only assigned squads", async () => {
    // Its own scheduled fixture: the previous test completed `fixtureId`, so
    // the dashboard must not depend on that one still being upcoming.
    const upcomingId = crypto.randomUUID();
    await db.insert(schema.fixtures).values({
      id: upcomingId,
      clubId: club,
      homeTeamId: squad,
      awayTeamId: otherSquad,
      venueId,
      scheduledAt: new Date(Date.now() + 7 * DAY),
      fixtureStatus: "scheduled",
    });

    const summary = await getCoachDashboard(db, club, coach);
    expect(summary.squadCount).toBe(1);
    expect(summary.squads[0]?.name).toBe("1st XI");
    expect(summary.squads[0]?.playerCount).toBe(0);
    // Soonest upcoming fixture across the assigned squads.
    expect(summary.nextFixture?.id).toBe(upcomingId);
    expect(summary.upcomingFixtures.map((f) => f.id)).toContain(upcomingId);
    // The completed fixture from the previous test shows as a result, not upcoming.
    expect(summary.recentResults.map((r) => r.id)).toContain(fixtureId);
  });
});
maybe("coach fixture and player detail scoping", () => {
  const { db, client, schema } = testDb();
  let club = "";
  let otherClub = "";
  let coach = "";
  let otherCoach = "";
  let squad = "";
  let player = "";
  let fixtureId = "";
  let strangerFixtureId = "";

  beforeAll(async () => {
    await truncateAll(client);

    club = await createClub(db, "detail-club");
    otherClub = await createClub(db, "detail-club-b");

    coach = await createUser(db, "detail.coach@d.test");
    otherCoach = await createUser(db, "other.coach@d.test");
    player = await createUser(db, "detail.player@d.test");
    await addMembership(db, club, coach, "active");
    await addMembership(db, club, player, "active");
    await addMembership(db, otherClub, otherCoach, "active");

    squad = crypto.randomUUID();
    const rivalSquad = crypto.randomUUID();
    const otherSquad = crypto.randomUUID();
    await db.insert(schema.teams).values([
      { id: squad, clubId: club, name: "1st XI", slug: "detail-1st-xi" },
      { id: rivalSquad, clubId: club, name: "2nd XI", slug: "detail-2nd-xi" },
      { id: otherSquad, clubId: otherClub, name: "Other XI", slug: "detail-other-xi" },
    ]);
    await db.insert(schema.teamMemberships).values([
      {
        id: crypto.randomUUID(),
        clubId: club,
        teamId: squad,
        userId: coach,
        membershipType: "coach",
        status: "active",
      },
      {
        id: crypto.randomUUID(),
        clubId: otherClub,
        teamId: otherSquad,
        userId: otherCoach,
        membershipType: "coach",
        status: "active",
      },
    ]);
    await db.insert(schema.playerProfiles).values({
      userId: player,
      clubId: club,
      dateOfBirth: "2005-03-14",
      playerNumber: "77",
      dominantHand: "right",
      playingPosition: "All-rounder",
    });

    fixtureId = crypto.randomUUID();
    await db.insert(schema.fixtures).values({
      id: fixtureId,
      clubId: club,
      homeTeamId: squad,
      awayTeamId: rivalSquad,
      scheduledAt: new Date(Date.now() + DAY),
      fixtureStatus: "scheduled",
    });
    // Same club, but neither side involves this coach's squad.
    strangerFixtureId = crypto.randomUUID();
    await db.insert(schema.fixtures).values({
      id: strangerFixtureId,
      clubId: club,
      homeTeamId: rivalSquad,
      awayTeamId: rivalSquad,
      scheduledAt: new Date(Date.now() + DAY),
      fixtureStatus: "scheduled",
    });
  });

  afterAll(async () => {
    await client.end({ timeout: 5 });
  });

  it("getCoachFixture returns a fixture involving an assigned squad", async () => {
    const fixture = await getCoachFixture(db, club, coach, fixtureId);
    expect(fixture?.homeTeamName).toBe("1st XI");
    expect(fixture?.squadId).toBe(squad);
    expect(fixture?.fixtureStatus).toBe("scheduled");
  });

  it("getCoachFixture refuses a fixture not involving the coach's squads", async () => {
    expect(await getCoachFixture(db, club, coach, strangerFixtureId)).toBeNull();
  });

  it("getCoachFixture refuses a fixture id from another club", async () => {
    expect(await getCoachFixture(db, otherClub, otherCoach, fixtureId)).toBeNull();
    expect(await getCoachFixture(db, club, otherCoach, fixtureId)).toBeNull();
  });

  it("getCoachPlayerDetail reads real profile fields for an assigned player", async () => {
    // The helper's default membership is a club-level one; the screen only
    // opens players who hold a player membership ON this squad.
    await db.insert(schema.teamMemberships).values({
      id: crypto.randomUUID(),
      clubId: club,
      teamId: squad,
      userId: player,
      membershipType: "player",
      status: "active",
    });
    const detail = await getCoachPlayerDetail(db, club, coach, squad, player);
    expect(detail?.playingPosition).toBe("All-rounder");
    expect(detail?.jerseyNumber).toBeNull();
    expect(detail?.dateOfBirth).toBe("2005-03-14");
  });

  it("getCoachPlayerDetail refuses a coach from another squad or club", async () => {
    expect(await getCoachPlayerDetail(db, club, otherCoach, squad, player)).toBeNull();
    expect(await getCoachPlayerDetail(db, otherClub, otherCoach, squad, player)).toBeNull();
  });

  it("getCoachPlayerDetail refuses a player reading another player's profile", async () => {
    const secondPlayer = await createUser(db, "detail.player2@d.test");
    await db.insert(schema.teamMemberships).values({
      id: crypto.randomUUID(),
      clubId: club,
      teamId: squad,
      userId: secondPlayer,
      membershipType: "player",
      status: "active",
    });
    // A player membership is not a coaching assignment.
    expect(await getCoachPlayerDetail(db, club, secondPlayer, squad, player)).toBeNull();
  });
});

maybe("coach session roll and reports", () => {
  const { db, client, schema } = testDb();
  let club = "";
  let coach = "";
  let otherCoach = "";
  let squad = "";
  let otherSquad = "";
  let sessionId = "";
  let otherSessionId = "";
  let p1 = "";
  let p2 = "";

  beforeAll(async () => {
    await truncateAll(client);

    club = await createClub(db, "roll-club");
    coach = await createUser(db, "roll.coach@r.test");
    otherCoach = await createUser(db, "roll.other@r.test");
    p1 = await createUser(db, "roll.p1@r.test");
    p2 = await createUser(db, "roll.p2@r.test");
    await addMembership(db, club, coach, "active");
    await addMembership(db, club, otherCoach, "active");

    squad = crypto.randomUUID();
    otherSquad = crypto.randomUUID();
    await db.insert(schema.teams).values([
      { id: squad, clubId: club, name: "1st XI", slug: "roll-1st-xi" },
      { id: otherSquad, clubId: club, name: "2nd XI", slug: "roll-2nd-xi" },
    ]);
    await db.insert(schema.teamMemberships).values([
      { id: crypto.randomUUID(), clubId: club, teamId: squad, userId: coach, membershipType: "coach", status: "active" },
      { id: crypto.randomUUID(), clubId: club, teamId: otherSquad, userId: otherCoach, membershipType: "coach", status: "active" },
      { id: crypto.randomUUID(), clubId: club, teamId: squad, userId: p1, membershipType: "player", status: "active", jerseyNumber: 7 },
      { id: crypto.randomUUID(), clubId: club, teamId: squad, userId: p2, membershipType: "player", status: "active" },
    ]);

    sessionId = crypto.randomUUID();
    otherSessionId = crypto.randomUUID();
    await db.insert(schema.trainingSessions).values([
      { id: sessionId, clubId: club, teamId: squad, title: "Nets", startsAt: new Date(Date.now() - DAY), sessionStatus: "completed" },
      { id: otherSessionId, clubId: club, teamId: otherSquad, title: "Other squad session", startsAt: new Date(Date.now() - DAY), sessionStatus: "completed" },
    ]);
    await db.insert(schema.attendanceRecords).values([
      { id: crypto.randomUUID(), clubId: club, sessionId, userId: p1, attendanceStatus: "present" },
      { id: crypto.randomUUID(), clubId: club, sessionId, userId: p2, attendanceStatus: "absent" },
    ]);
  });

  afterAll(async () => {
    await client.end({ timeout: 5 });
  });

  it("getCoachSessionRoll returns the roster with real marks", async () => {
    const roll = await getCoachSessionRoll(db, club, coach, sessionId);
    expect(roll?.roster.length).toBe(2);
    const byName = new Map(roll?.roster.map((r) => [r.userId, r]));
    expect(byName.get(p1)?.status).toBe("present");
    expect(byName.get(p2)?.status).toBe("absent");
  });

  it("getCoachSessionRoll refuses a session for another coach's squad", async () => {
    expect(await getCoachSessionRoll(db, club, otherCoach, sessionId)).toBeNull();
    expect(await getCoachSessionRoll(db, club, coach, otherSessionId)).toBeNull();
  });

  it("getCoachReports tallies wins, losses and attendance from real rows", async () => {
    // One completed fixture for the coach's squad: a win.
    await db.insert(schema.fixtures).values({
      id: crypto.randomUUID(),
      clubId: club,
      homeTeamId: squad,
      awayTeamId: otherSquad,
      scheduledAt: new Date(Date.now() - 2 * DAY),
      fixtureStatus: "completed",
      homeScore: "200",
      awayScore: "150",
    });
    const report = await getCoachReports(db, club, coach);
    expect(report.wins).toBe(1);
    expect(report.losses).toBe(0);
    expect(report.playedFixtures).toBe(1);
    expect(report.attendanceRate).toBe(50); // 1 present + 1 absent marked
    const p1Row = report.players.find((p) => p.userId === p1);
    expect(p1Row?.unexcusedRate).toBe(0);
    const p2Row = report.players.find((p) => p.userId === p2);
    expect(p2Row?.unexcusedRate).toBe(100);
  });

  it("getCoachReports never counts another squad's fixture or marks", async () => {
    await db.insert(schema.fixtures).values({
      id: crypto.randomUUID(),
      clubId: club,
      homeTeamId: otherSquad,
      awayTeamId: otherSquad,
      scheduledAt: new Date(Date.now() - 3 * DAY),
      fixtureStatus: "completed",
      homeScore: "10",
      awayScore: "90",
    });
    await db.insert(schema.attendanceRecords).values({
      id: crypto.randomUUID(),
      clubId: club,
      sessionId: otherSessionId,
      userId: p1,
      attendanceStatus: "absent",
    });
    const report = await getCoachReports(db, club, coach);
    expect(report.playedFixtures).toBe(1); // foreign fixture excluded
    expect(report.wins).toBe(1);
    expect(report.attendanceRate).toBe(50); // foreign-session mark excluded
    const p1Row = report.players.find((p) => p.userId === p1);
    expect(p1Row?.marked).toBe(1);
    expect(p1Row?.absent).toBe(0);
  });
});
