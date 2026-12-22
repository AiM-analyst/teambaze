import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  assignTeamMember,
  changeFixtureLineup,
  createClubFixture,
  deleteClubFixture,
  getCoachFixture,
  getPlayerFixtureDetail,
  getPlayerFixtureLineup,
  listClubFixtures,
  listCoachFixtureAvailability,
  saveFixtureAvailability,
  updateClubFixture,
} from "../src/index.js";
import { addMembership, createClub, createUser, testDb, truncateAll } from "./helpers.js";

const { db, client, schema } = testDb();
let clubId: string;
let coachId: string;
let playerId: string;
let outsiderId: string;
let teamId: string;
let fixtureId: string;

beforeEach(async () => {
  await truncateAll(client);
  coachId = await createUser(db, "match-coach@example.test");
  playerId = await createUser(db, "match-player@example.test");
  outsiderId = await createUser(db, "other-player@example.test");
  clubId = await createClub(db, "match-club", coachId);
  await addMembership(db, clubId, coachId);
  await addMembership(db, clubId, playerId);
  await addMembership(db, clubId, outsiderId);
  const [team] = await db.insert(schema.teams)
    .values({ clubId, name: "First XI", slug: "first-xi" }).returning();
  teamId = team.id;
  await assignTeamMember(db, { clubId, teamId, userId: coachId, membershipType: "coach", actorUserId: coachId });
  await assignTeamMember(db, { clubId, teamId, userId: playerId, membershipType: "player", actorUserId: coachId });
  const fixture = await createClubFixture(db, {
    clubId,
    actorUserId: coachId,
    input: { awayTeamId: teamId, opponentName: "Harbour Cricket Club", scheduledAt: new Date(Date.now() + 86400000).toISOString() },
  });
  if (!fixture.ok) throw Error(fixture.code);
  fixtureId = fixture.fixtureId;
});

afterAll(() => client.end());

describe("fixtures against an external opponent", () => {
  it("shares opponent and completed scores with coaches and players", async () => {
    const coach = await getCoachFixture(db, clubId, coachId, fixtureId);
    expect(coach?.homeTeamName).toBe("Harbour Cricket Club");
    const player = await getPlayerFixtureDetail(db, clubId, playerId, fixtureId);
    expect(player?.homeTeamName).toBe("Harbour Cricket Club");
    expect(player?.homeScore).toBeNull();

    await updateClubFixture(db, {
      clubId, fixtureId, actorUserId: coachId,
      input: { fixtureStatus: "completed", homeScore: "135/9", awayScore: "141/4" },
    });
    expect(await getPlayerFixtureDetail(db, clubId, playerId, fixtureId)).toMatchObject({
      fixtureStatus: "completed", homeScore: "135/9", awayScore: "141/4",
    });
  });

  it("keeps lineup drafts private and releases an ordered selection to current squad players", async () => {
    const scope = { clubId, fixtureId, teamId };
    expect(await changeFixtureLineup(db, {
      ...scope, coachId: outsiderId, change: { action: "save", playerIds: [playerId] },
    })).toMatchObject({ ok: false, code: "not_found" });
    expect(await changeFixtureLineup(db, {
      ...scope, coachId, change: { action: "save", playerIds: [outsiderId] },
    })).toMatchObject({ ok: false, code: "invalid_lineup" });

    const secondId = await createUser(db, "second-player@example.test");
    await addMembership(db, clubId, secondId);
    await assignTeamMember(db, { clubId, teamId, userId: secondId, membershipType: "player", actorUserId: coachId });

    const save = (playerIds: string[]) => changeFixtureLineup(db, {
      ...scope, coachId, change: { action: "save", playerIds },
    });
    expect(await save([secondId, playerId])).toMatchObject({ ok: true });
    expect(await getPlayerFixtureLineup(db, { ...scope, userId: playerId })).toBeNull();
    expect(await changeFixtureLineup(db, { ...scope, coachId, change: { action: "publish" } }))
      .toMatchObject({ ok: true });
    expect((await getPlayerFixtureLineup(db, { ...scope, userId: playerId }))?.map((player) => player.id))
      .toEqual([secondId, playerId]);
    expect(await getPlayerFixtureLineup(db, { ...scope, userId: outsiderId })).toBeNull();
    expect(await save([playerId])).toMatchObject({ ok: true });
    expect((await getPlayerFixtureLineup(db, { ...scope, userId: playerId }))?.map((player) => player.id))
      .toEqual([secondId, playerId]);
    await changeFixtureLineup(db, { ...scope, coachId, change: { action: "unpublish" } });
    expect(await getPlayerFixtureLineup(db, { ...scope, userId: playerId })).toBeNull();
  });

  it("records an eligible player's latest response and restricts coach access to the squad", async () => {
    expect(await saveFixtureAvailability(db, { clubId, fixtureId, userId: outsiderId, response: "available" }))
      .toEqual({ ok: false, code: "not_found" });
    expect(await saveFixtureAvailability(db, { clubId, fixtureId, userId: playerId, response: "available" }))
      .toEqual({ ok: true });
    expect(await saveFixtureAvailability(db, { clubId, fixtureId, userId: playerId, response: "tentative" }))
      .toEqual({ ok: true });
    const responses = await listCoachFixtureAvailability(db, { clubId, fixtureId, coachId, teamId });
    expect(responses).toEqual([{ userId: playerId, name: "match-player@example.test", response: "tentative" }]);
    expect(await listCoachFixtureAvailability(db, { clubId, fixtureId, coachId: outsiderId, teamId })).toEqual([]);

    await updateClubFixture(db, { clubId, fixtureId, actorUserId: coachId, input: { fixtureStatus: "completed" } });
    expect(await saveFixtureAvailability(db, { clubId, fixtureId, userId: playerId, response: "unavailable" }))
      .toEqual({ ok: false, code: "responses_closed" });
  });

  it("deletes a fixture and its dependent matchday records", async () => {
    expect(await deleteClubFixture(db, { clubId, fixtureId, actorUserId: coachId }))
      .toEqual({ ok: true, fixtureId });
    expect((await listClubFixtures(db, clubId)).some((fixture) => fixture.id === fixtureId)).toBe(false);
    expect(await deleteClubFixture(db, { clubId, fixtureId, actorUserId: coachId }))
      .toMatchObject({ ok: false, code: "not_found" });
  });
});
