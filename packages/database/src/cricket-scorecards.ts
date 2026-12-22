import { and, eq, ne, sql } from "drizzle-orm";
import { getFixtureSquadPlayers } from "./fixture-availability.js";
import { writeAuditLog } from "./audit.js";
import type { Db } from "./client.js";
import { compactInningsScore, cricketResult, normaliseCricketScorecard, type CricketScorecard } from "./cricket-scorecard-content.js";
import { clubs, cricketScorecards, fixtureLineups, fixtures, sports, teams, venues } from "./schema/index.js";

type ReadDb = Pick<Db, "select">;

export async function getCricketMatch(db: ReadDb, clubId: string, fixtureId: string) {
  const [fixture] = await db.select({
    id: fixtures.id, homeTeamId: fixtures.homeTeamId, awayTeamId: fixtures.awayTeamId,
    opponentName: fixtures.opponentName, scheduledAt: fixtures.scheduledAt, status: fixtures.fixtureStatus,
    homeScore: fixtures.homeScore, awayScore: fixtures.awayScore, summary: fixtures.resultSummary,
    sport: sports.slug, timezone: clubs.timezone, venueName: venues.name,
  }).from(fixtures)
    .innerJoin(clubs, eq(clubs.id, fixtures.clubId))
    .leftJoin(venues, and(eq(venues.id, fixtures.venueId), eq(venues.clubId, fixtures.clubId)))
    .leftJoin(sports, eq(sports.id, sql`coalesce(${fixtures.sportId}, ${clubs.primarySportId})`))
    .where(and(eq(fixtures.clubId, clubId), eq(fixtures.id, fixtureId))).limit(1);
  if (!fixture) return null;
  const rows = await db.select({ id: teams.id, name: teams.name }).from(teams).where(eq(teams.clubId, clubId));
  const names = new Map(rows.map((row) => [row.id, row.name]));
  return {
    ...fixture,
    home: (fixture.homeTeamId ? names.get(fixture.homeTeamId) : fixture.opponentName) ?? "Home team",
    away: (fixture.awayTeamId ? names.get(fixture.awayTeamId) : fixture.opponentName) ?? "Away team",
  };
}

export async function getCricketScorecard(db: ReadDb, clubId: string, fixtureId: string) {
  const [record] = await db.select({
    draft: cricketScorecards.draft, published: cricketScorecards.published,
    publishedAt: cricketScorecards.publishedAt, playCricketMatchId: cricketScorecards.playCricketMatchId,
  }).from(cricketScorecards).where(and(eq(cricketScorecards.clubId, clubId), eq(cricketScorecards.fixtureId, fixtureId)));
  return record ?? null;
}

export async function getScorecardLineupDefaults(
  db: Db, clubId: string, fixtureId: string, teamId: string | null,
): Promise<string[]> {
  if (!teamId) return [];
  const [lineup] = await db.select({ players: fixtureLineups.publishedPlayerIds })
    .from(fixtureLineups).where(and(
      eq(fixtureLineups.clubId, clubId), eq(fixtureLineups.fixtureId, fixtureId), eq(fixtureLineups.teamId, teamId),
    ));
  // Start a new scorecard with the selected team's active player roster. If a
  // published matchday lineup exists, use that narrower selection instead.
  const roster = await getFixtureSquadPlayers(db, { clubId, fixtureId, teamId });
  if (!lineup?.players?.length) return roster.map((player) => player.name);
  const names = new Map(roster.map((player) => [player.userId, player.name]));
  return lineup.players.flatMap((id) => {
    const name = names.get(id);
    return name ? [name] : [];
  });
}

type ScorecardChange =
  | { action: "save"; scorecard: unknown }
  | { action: "import"; scorecard: CricketScorecard; externalId: string }
  | { action: "publish" };

export async function changeCricketScorecard(db: Db, opts: {
  clubId: string; fixtureId: string; actorId: string; change: ScorecardChange;
}) {
  const condition = and(eq(fixtures.clubId, opts.clubId), eq(fixtures.id, opts.fixtureId));
  return db.transaction(async (tx) => {
    // Serialize scores and provider identifiers per club; the fixture lock also coordinates match updates.
    await tx.select({ id: clubs.id }).from(clubs).where(eq(clubs.id, opts.clubId)).for("update");
    const [fixture] = await tx.select({ id: fixtures.id }).from(fixtures).where(condition).for("update");
    if (!fixture) return { ok: false, code: "not_found" } as const;

    const match = await getCricketMatch(tx, opts.clubId, opts.fixtureId);
    if (match?.sport && match.sport !== "cricket") return { ok: false, code: "not_cricket" } as const;
    const { action } = opts.change;
    const existing = await getCricketScorecard(tx, opts.clubId, opts.fixtureId);
    const now = new Date();

    if (opts.change.action === "publish") {
      const draft = existing?.draft;
      const result = draft && cricketResult(draft);
      if (!draft || !result) return { ok: false, code: "incomplete_scorecard" } as const;
      const score = (side: "home" | "away") =>
        draft.innings.filter((innings) => innings.side === side).map(compactInningsScore).filter(Boolean).join(" & ") || null;
      const clubIsHome = Boolean(match?.homeTeamId) || !match?.awayTeamId;
      const summary = result.outcome === "home" || result.outcome === "away"
        ? (result.outcome === (clubIsHome ? "home" : "away") ? "Win" : "Loss")
        : ({ tie: "Draw", draw: "Draw", no_result: "No result" }[result.outcome]);
      await tx.update(cricketScorecards).set({ published: draft, publishedAt: now, updatedAt: now })
        .where(eq(cricketScorecards.fixtureId, opts.fixtureId));
      await tx.update(fixtures).set({
        fixtureStatus: "completed", homeScore: score("home")?.slice(0, 32) ?? null,
        awayScore: score("away")?.slice(0, 32) ?? null, resultSummary: summary,
        completedAt: now, updatedAt: now,
      }).where(condition);
    } else {
      if (opts.change.action === "import") {
        const [duplicate] = await tx.select({ fixtureId: cricketScorecards.fixtureId }).from(cricketScorecards)
          .where(and(eq(cricketScorecards.clubId, opts.clubId), eq(cricketScorecards.playCricketMatchId, opts.change.externalId),
            ne(cricketScorecards.fixtureId, opts.fixtureId)));
        if (duplicate) return { ok: false, code: "duplicate_provider_match" } as const;
      }
      const patch = {
        draft: normaliseCricketScorecard(opts.change.scorecard), updatedAt: now,
        ...(opts.change.action === "import" ? { playCricketMatchId: opts.change.externalId } : {}),
      };
      await tx.insert(cricketScorecards).values({ fixtureId: opts.fixtureId, clubId: opts.clubId, ...patch })
        .onConflictDoUpdate({ target: cricketScorecards.fixtureId, set: patch });
    }
    await writeAuditLog(tx, {
      actorUserId: opts.actorId, clubId: opts.clubId, action: `fixture.scorecard_${action}`,
      resourceType: "fixture", resourceId: opts.fixtureId,
    });
    return { ok: true, record: await getCricketScorecard(tx, opts.clubId, opts.fixtureId) } as const;
  });
}
