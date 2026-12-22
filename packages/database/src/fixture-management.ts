/**
 * Fixture management for the Club Admin workspace.
 *
 * Fixtures reference club teams by id and may name an external opponent. Every write verifies
 * that the referenced teams belong to the SAME club, so a crafted request
 * cannot schedule a fixture against another tenant's team.
 */
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { clubs, cricketScorecards, fixtures, seasons, sports, teams, venues } from "./schema/index.js";
import type { Db } from "./client.js";
import { writeAuditLog } from "./audit.js";

export const FIXTURE_STATUS_VALUES = [
  "scheduled",
  "rescheduled",
  "in_progress",
  "completed",
  "cancelled",
  "postponed",
] as const;
export type FixtureStatusValue = (typeof FIXTURE_STATUS_VALUES)[number];

/** Derive the club-facing outcome whenever both sides have numeric scores. */
export function automaticFixtureResult(input: {
  homeScore?: string | null;
  awayScore?: string | null;
  homeTeamId?: string | null;
  awayTeamId?: string | null;
}): "Win" | "Loss" | "Draw" | null {
  if (input.homeScore == null || input.awayScore == null) return null;
  const parseScore = (value: string) => {
    const match = value.match(/^\s*(\d+)/);
    return match ? Number(match[1]) : Number.NaN;
  };
  const home = parseScore(input.homeScore);
  const away = parseScore(input.awayScore);
  if (!Number.isFinite(home) || !Number.isFinite(away)) return null;
  if (home === away) return "Draw";
  // A normal external fixture has exactly one local team. For an internal
  // fixture, the home team is the club-facing side by convention.
  const clubIsHome = Boolean(input.homeTeamId) || !input.awayTeamId;
  const clubScore = clubIsHome ? home : away;
  const opponentScore = clubIsHome ? away : home;
  return clubScore > opponentScore ? "Win" : "Loss";
}

export interface FixtureSummary {
  id: string;
  homeTeamId: string | null;
  awayTeamId: string | null;
  homeTeamName: string | null;
  awayTeamName: string | null;
  opponentName: string | null;
  sport: string | null;
  scorecardPublished: boolean;
  venueName: string | null;
  seasonName: string | null;
  scheduledAt: Date | null;
  fixtureStatus: FixtureStatusValue;
  homeScore: string | null;
  awayScore: string | null;
  resultSummary: string | null;
}

/** All fixtures for a club, soonest first, with team/venue names resolved. */
export async function listClubFixtures(
  db: Db,
  clubId: string,
  upcoming?: { from: Date; limit: number },
): Promise<FixtureSummary[]> {
  const query = db
    .select({
      id: fixtures.id,
      homeTeamId: fixtures.homeTeamId,
      awayTeamId: fixtures.awayTeamId,
      opponentName: fixtures.opponentName,
      sport: sports.slug,
      scorecardPublished: sql<boolean>`${cricketScorecards.publishedAt} is not null`,
      scheduledAt: fixtures.scheduledAt,
      fixtureStatus: fixtures.fixtureStatus,
      homeScore: fixtures.homeScore,
      awayScore: fixtures.awayScore,
      resultSummary: fixtures.resultSummary,
      venueName: venues.name,
      seasonName: seasons.name,
    })
    .from(fixtures)
    .innerJoin(clubs, eq(clubs.id, fixtures.clubId))
    .leftJoin(sports, eq(sports.id, sql`coalesce(${fixtures.sportId}, ${clubs.primarySportId})`))
    .leftJoin(cricketScorecards, and(eq(cricketScorecards.fixtureId, fixtures.id), eq(cricketScorecards.clubId, fixtures.clubId)))
    .leftJoin(venues, eq(venues.id, fixtures.venueId))
    .leftJoin(seasons, eq(seasons.id, fixtures.seasonId))
    .where(and(
      eq(fixtures.clubId, clubId),
      upcoming && sql`${fixtures.scheduledAt} >= ${upcoming.from.toISOString()}::timestamptz
        AND ${fixtures.fixtureStatus} IN ('scheduled', 'rescheduled')`,
    ))
    .orderBy(asc(fixtures.scheduledAt), desc(fixtures.createdAt));
  const rows = await (upcoming ? query.limit(upcoming.limit) : query);

  const teamIds = [
    ...new Set(
      rows.flatMap((row) => [row.homeTeamId, row.awayTeamId]).filter((id): id is string => Boolean(id)),
    ),
  ];
  const teamRows = teamIds.length
    ? await db
        .select({ id: teams.id, name: teams.name })
        .from(teams)
        .where(and(eq(teams.clubId, clubId), inArray(teams.id, teamIds)))
    : [];
  const teamNames = new Map(teamRows.map((team) => [team.id, team.name]));

  return rows.map((row) => ({
    ...row,
    fixtureStatus: row.fixtureStatus as FixtureStatusValue,
    homeTeamName: row.homeTeamId ? teamNames.get(row.homeTeamId) ?? null : row.opponentName,
    awayTeamName: row.awayTeamId ? teamNames.get(row.awayTeamId) ?? null : row.opponentName,
  }));
}

export type FixtureWriteResult =
  | { ok: true; fixtureId: string }
  | { ok: false; code: "not_found" | "invalid_team" | "invalid_opponent" | "invalid_status" | "invalid_date" | "scorecard_owns_result" };

export interface FixtureInput {
  homeTeamId?: string | null;
  awayTeamId?: string | null;
  opponentName?: string | null;
  venueId?: string | null;
  seasonId?: string | null;
  scheduledAt?: string | null;
  fixtureStatus?: string;
  homeScore?: string | null;
  awayScore?: string | null;
  resultSummary?: string | null;
}

/** Verify every referenced id belongs to this club before writing. */
async function assertClubScoped(
  db: Pick<Db, "select">,
  clubId: string,
  input: FixtureInput,
): Promise<boolean> {
  const teamIds = [input.homeTeamId, input.awayTeamId].filter((id): id is string => Boolean(id));
  if (teamIds.length) {
    const found = await db
      .select({ id: teams.id })
      .from(teams)
      .where(and(eq(teams.clubId, clubId), inArray(teams.id, teamIds)));
    if (found.length !== new Set(teamIds).size) return false;
  }
  if (input.venueId) {
    const found = await db
      .select({ id: venues.id })
      .from(venues)
      .where(and(eq(venues.clubId, clubId), eq(venues.id, input.venueId)))
      .limit(1);
    if (found.length === 0) return false;
  }
  if (input.seasonId) {
    const found = await db
      .select({ id: seasons.id })
      .from(seasons)
      .where(and(eq(seasons.clubId, clubId), eq(seasons.id, input.seasonId)))
      .limit(1);
    if (found.length === 0) return false;
  }
  return true;
}

function parseDate(value: string | null | undefined): Date | null | "invalid" {
  if (value === null || value === undefined || value === "") return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "invalid" : date;
}

export async function createClubFixture(
  db: Db,
  opts: { clubId: string; actorUserId: string; input: FixtureInput },
): Promise<FixtureWriteResult> {
  const opponentName = opts.input.opponentName?.trim().slice(0, 200) || null;
  if (opponentName && Boolean(opts.input.homeTeamId) === Boolean(opts.input.awayTeamId)) {
    return { ok: false, code: "invalid_opponent" };
  }
  const scheduledAt = parseDate(opts.input.scheduledAt);
  if (scheduledAt === "invalid") return { ok: false, code: "invalid_date" };
  const status = opts.input.fixtureStatus ?? "scheduled";
  if (!FIXTURE_STATUS_VALUES.includes(status as FixtureStatusValue)) {
    return { ok: false, code: "invalid_status" };
  }
  if (!(await assertClubScoped(db, opts.clubId, opts.input))) {
    return { ok: false, code: "invalid_team" };
  }
  const automaticResult = automaticFixtureResult(opts.input);

  return db.transaction(async (tx) => {
    const [created] = await tx
      .insert(fixtures)
      .values({
        clubId: opts.clubId,
        homeTeamId: opts.input.homeTeamId ?? null,
        awayTeamId: opts.input.awayTeamId ?? null,
        opponentName,
        venueId: opts.input.venueId ?? null,
        seasonId: opts.input.seasonId ?? null,
        scheduledAt,
        fixtureStatus: automaticResult ? "completed" : (status as FixtureStatusValue),
        homeScore: opts.input.homeScore ?? null,
        awayScore: opts.input.awayScore ?? null,
        resultSummary: automaticResult ?? opts.input.resultSummary ?? null,
        updatedAt: new Date(),
      })
      .returning({ id: fixtures.id });

    await writeAuditLog(tx, {
      actorUserId: opts.actorUserId,
      clubId: opts.clubId,
      action: "fixture.created",
      resourceType: "fixture",
      resourceId: created.id,
      newValues: {
        homeTeamId: opts.input.homeTeamId ?? null,
        awayTeamId: opts.input.awayTeamId ?? null,
        opponentName,
        scheduledAt: scheduledAt ? scheduledAt.toISOString() : null,
      },
    });
    return { ok: true, fixtureId: created.id } as const;
  });
}

export async function updateClubFixture(
  db: Db,
  opts: { clubId: string; fixtureId: string; actorUserId: string; input: FixtureInput },
): Promise<FixtureWriteResult> {
  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(fixtures)
      .where(and(eq(fixtures.id, opts.fixtureId), eq(fixtures.clubId, opts.clubId)))
      .limit(1).for("update");
    if (!existing) return { ok: false, code: "not_found" };

    const values: Record<string, unknown> = { updatedAt: new Date() };
    if (opts.input.scheduledAt !== undefined) {
      const scheduledAt = parseDate(opts.input.scheduledAt);
      if (scheduledAt === "invalid") return { ok: false, code: "invalid_date" };
      values.scheduledAt = scheduledAt;
    }
    if (opts.input.fixtureStatus !== undefined) {
      if (!FIXTURE_STATUS_VALUES.includes(opts.input.fixtureStatus as FixtureStatusValue)) {
        return { ok: false, code: "invalid_status" };
      }
      values.fixtureStatus = opts.input.fixtureStatus;
      if (opts.input.fixtureStatus === "completed" && existing.fixtureStatus !== "completed") values.completedAt = new Date();
    }
    for (const key of ["homeTeamId", "awayTeamId", "venueId", "seasonId"] as const) {
      if (opts.input[key] !== undefined) values[key] = opts.input[key];
    }
    for (const key of ["homeScore", "awayScore", "resultSummary"] as const) {
      if (opts.input[key] !== undefined) values[key] = opts.input[key];
    }

    const home = opts.input.homeTeamId === undefined ? existing.homeTeamId : opts.input.homeTeamId;
    const away = opts.input.awayTeamId === undefined ? existing.awayTeamId : opts.input.awayTeamId;
    if (opts.input.opponentName !== undefined) {
      const name = opts.input.opponentName?.trim().slice(0, 200) || null;
      if (name && Boolean(home) === Boolean(away)) return { ok: false, code: "invalid_opponent" };
      values.opponentName = name;
    } else if (Boolean(home) === Boolean(away) &&
      (opts.input.homeTeamId !== undefined || opts.input.awayTeamId !== undefined)) {
      values.opponentName = null;
    }

    if (!(await assertClubScoped(tx, opts.clubId, opts.input))) {
      return { ok: false, code: "invalid_team" };
    }

    const automaticResult = automaticFixtureResult({
      homeScore: opts.input.homeScore === undefined ? existing.homeScore : opts.input.homeScore,
      awayScore: opts.input.awayScore === undefined ? existing.awayScore : opts.input.awayScore,
      homeTeamId: home,
      awayTeamId: away,
    });
    if (automaticResult) {
      values.resultSummary = automaticResult;
      values.fixtureStatus = "completed";
      if (existing.fixtureStatus !== "completed") values.completedAt = new Date();
    }

    const resultChanged = (
      ["fixtureStatus", "homeScore", "awayScore", "resultSummary", "homeTeamId", "awayTeamId", "opponentName"] as const
    ).some((key) => key in values && values[key] !== existing[key]);
    if (resultChanged) {
      const [card] = await tx.select({ publishedAt: cricketScorecards.publishedAt }).from(cricketScorecards)
        .where(and(eq(cricketScorecards.fixtureId, opts.fixtureId), eq(cricketScorecards.clubId, opts.clubId)));
      if (card?.publishedAt) return { ok: false, code: "scorecard_owns_result" } as const;
    }

    await tx.update(fixtures).set(values).where(eq(fixtures.id, opts.fixtureId));
    await writeAuditLog(tx, {
      actorUserId: opts.actorUserId,
      clubId: opts.clubId,
      action: "fixture.updated",
      resourceType: "fixture",
      resourceId: opts.fixtureId,
      oldValues: {
        fixtureStatus: existing.fixtureStatus,
        scheduledAt: existing.scheduledAt ? existing.scheduledAt.toISOString() : null,
      },
      newValues: values as Record<string, unknown>,
    });
    return { ok: true, fixtureId: opts.fixtureId } as const;
  });
}

/** Delete a fixture and its dependent line-ups, RSVPs and scorecard records. */
export async function deleteClubFixture(
  db: Db,
  opts: { clubId: string; fixtureId: string; actorUserId: string },
): Promise<FixtureWriteResult> {
  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select({
        id: fixtures.id,
        fixtureStatus: fixtures.fixtureStatus,
        scheduledAt: fixtures.scheduledAt,
        homeTeamId: fixtures.homeTeamId,
        awayTeamId: fixtures.awayTeamId,
        opponentName: fixtures.opponentName,
      })
      .from(fixtures)
      .where(and(eq(fixtures.id, opts.fixtureId), eq(fixtures.clubId, opts.clubId)))
      .limit(1)
      .for("update");
    if (!existing) return { ok: false, code: "not_found" };

    await tx.delete(fixtures).where(and(eq(fixtures.id, opts.fixtureId), eq(fixtures.clubId, opts.clubId)));
    await writeAuditLog(tx, {
      actorUserId: opts.actorUserId,
      clubId: opts.clubId,
      action: "fixture.deleted",
      resourceType: "fixture",
      resourceId: opts.fixtureId,
      oldValues: {
        fixtureStatus: existing.fixtureStatus,
        scheduledAt: existing.scheduledAt ? existing.scheduledAt.toISOString() : null,
        homeTeamId: existing.homeTeamId,
        awayTeamId: existing.awayTeamId,
        opponentName: existing.opponentName,
      },
    });
    return { ok: true, fixtureId: opts.fixtureId } as const;
  });
}
