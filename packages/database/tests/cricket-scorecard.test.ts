import { afterAll, beforeEach, expect, it } from "vitest";
import {
  ballsInOvers, changeCricketScorecard, createClubFixture, cricketResult, getCricketMatch,
  getCricketScorecard, normaliseCricketScorecard, updateClubFixture,
} from "../src/index.js";
import { createClub, createUser, testDb, truncateAll } from "./helpers.js";

const { db, client, schema } = testDb();
let clubId: string;
let actorId: string;
let fixtureId: string;

beforeEach(async () => {
  await truncateAll(client);
  actorId = await createUser(db, "scorer@example.test");
  clubId = await createClub(db, "demo-scorecard", actorId);
  const [team] = await db.insert(schema.teams).values({ clubId, name: "First XI", slug: "first-xi" }).returning();
  const fixture = await createClubFixture(db, {
    clubId, actorUserId: actorId, input: { homeTeamId: team.id, opponentName: "Visiting XI" },
  });
  if (!fixture.ok) throw Error(fixture.code);
  fixtureId = fixture.fixtureId;
});
afterAll(() => client.end());

const innings = (secondRuns: number) => [
  { side: "home", extras: 8, wickets: 8, batting: [{ name: "A. Batter", runs: 62 }, { name: "B. Batter", runs: 50 }] },
  { side: "away", runs: secondRuns, wickets: 6, overs: "18.5" },
];

it("calculates chase and runs margins, separates ties from drawn matches and rejects incomplete totals", () => {
  expect(cricketResult(normaliseCricketScorecard({ innings: innings(123) }))).toEqual({ outcome: "away", margin: "by 4 wickets" });
  expect(cricketResult(normaliseCricketScorecard({ innings: innings(110) }))).toEqual({ outcome: "home", margin: "by 10 runs" });
  expect(cricketResult(normaliseCricketScorecard({ innings: innings(120) }))).toEqual({ outcome: "tie", margin: "" });
  expect(cricketResult(normaliseCricketScorecard({ decision: "draw", innings: innings(120) }))).toEqual({ outcome: "draw", margin: "" });
  expect(cricketResult(normaliseCricketScorecard({ innings: innings(120).slice(0, 1) }))).toBeNull();
  expect(ballsInOvers("39.5")).toBe(239);
  expect(ballsInOvers("39.6")).toBeNull();
});

it("keeps edits in a draft, releases the result atomically and preserves it from legacy edits", async () => {
  const scope = { clubId, fixtureId, actorId };
  const card = { innings: innings(110), players: { home: [{ name: "A. Batter" }] } };
  await changeCricketScorecard(db, { ...scope, change: { action: "save", scorecard: card } });
  expect((await getCricketScorecard(db, clubId, fixtureId))?.published).toBeNull();
  expect(await changeCricketScorecard(db, { ...scope, change: { action: "publish" } })).toMatchObject({ ok: true });
  expect(await getCricketMatch(db, clubId, fixtureId)).toMatchObject({
    status: "completed", homeScore: "120/8", awayScore: "110/6", summary: "First XI won by 10 runs",
  });

  await changeCricketScorecard(db, { ...scope, change: { action: "save", scorecard: { innings: innings(123) } } });
  expect((await getCricketScorecard(db, clubId, fixtureId))?.published?.innings[1]?.runs).toBe(110);
  expect(await updateClubFixture(db, {
    clubId, fixtureId, actorUserId: actorId, input: { homeScore: "122/8" },
  })).toEqual({ ok: false, code: "scorecard_owns_result" });
  const other = await createClub(db, "other-scorecard", actorId);
  expect(await getCricketScorecard(db, other, fixtureId)).toBeNull();
  expect(await changeCricketScorecard(db, { ...scope, clubId: other, change: { action: "publish" } }))
    .toEqual({ ok: false, code: "not_found" });
});
