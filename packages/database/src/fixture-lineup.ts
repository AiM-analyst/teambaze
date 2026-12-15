import { and, eq, or } from "drizzle-orm";
import { writeAuditLog } from "./audit.js";
import type { Db } from "./client.js";
import { isCoachOfSquad } from "./coach-management.js";
import { getFixtureSquadPlayers } from "./fixture-availability.js";
import { fixtureLineups, fixtures } from "./schema/index.js";

interface FixtureSquad {
  clubId: string;
  fixtureId: string;
  teamId: string;
}

function lineupFor({ clubId, fixtureId, teamId }: FixtureSquad) {
  return and(eq(fixtureLineups.clubId, clubId), eq(fixtureLineups.fixtureId, fixtureId), eq(fixtureLineups.teamId, teamId));
}

const lineupFields = {
  draftPlayerIds: fixtureLineups.draftPlayerIds,
  publishedPlayerIds: fixtureLineups.publishedPlayerIds,
  publishedAt: fixtureLineups.publishedAt,
};

export async function getCoachFixtureLineup(db: Db, scope: FixtureSquad & { coachId: string }) {
  if (!(await isCoachOfSquad(db, scope.clubId, scope.coachId, scope.teamId))) return null;
  const [lineup] = await db.select(lineupFields).from(fixtureLineups).where(lineupFor(scope));
  return lineup ?? null;
}

export async function getPlayerFixtureLineup(db: Db, scope: FixtureSquad & { userId: string }) {
  const [lineup] = await db.select({
    publishedPlayerIds: fixtureLineups.publishedPlayerIds,
  }).from(fixtureLineups).where(lineupFor(scope));
  if (!lineup?.publishedPlayerIds) return null;

  const roster = await getFixtureSquadPlayers(db, scope);
  const names = new Map(roster.map(({ userId, name }) => [userId, name]));
  if (!names.has(scope.userId)) return null;

  return lineup.publishedPlayerIds.flatMap((id) => {
    const name = names.get(id);
    return name ? [{ id, name }] : [];
  });
}

type Change =
  | { action: "save"; playerIds: string[] }
  | { action: "publish" | "unpublish" };

export async function changeFixtureLineup(db: Db, scope: FixtureSquad & { coachId: string; change: Change }) {
  if (!(await isCoachOfSquad(db, scope.clubId, scope.coachId, scope.teamId))) {
    return { ok: false, code: "not_found" } as const;
  }

  return db.transaction(async (tx) => {
    const [fixture] = await tx.select({ status: fixtures.fixtureStatus, scheduledAt: fixtures.scheduledAt })
      .from(fixtures).where(and(
        eq(fixtures.id, scope.fixtureId),
        eq(fixtures.clubId, scope.clubId),
        or(eq(fixtures.homeTeamId, scope.teamId), eq(fixtures.awayTeamId, scope.teamId)),
      )).for("update");
    if (!fixture) return { ok: false, code: "not_found" } as const;

    const { action } = scope.change;
    const now = new Date();
    if (action !== "unpublish" && (
      (fixture.status !== "scheduled" && fixture.status !== "rescheduled") ||
      !fixture.scheduledAt || fixture.scheduledAt <= now
    )) return { ok: false, code: "selection_closed" } as const;

    const [saved] = await tx.select(lineupFields).from(fixtureLineups).where(lineupFor(scope));
    const playerIds = scope.change.action === "save" ? scope.change.playerIds : saved?.draftPlayerIds ?? [];
    if (action !== "unpublish") {
      const roster = await getFixtureSquadPlayers(tx, scope);
      const eligible = new Set(roster.map((player) => player.userId));
      if (
        playerIds.length > 11 || new Set(playerIds).size !== playerIds.length ||
        playerIds.some((id) => !eligible.has(id)) || (action === "publish" && playerIds.length === 0)
      ) return { ok: false, code: "invalid_lineup" } as const;
    }

    const patch = {
      updatedAt: now,
      ...(action === "save" ? { draftPlayerIds: playerIds } : {}),
      ...(action === "publish" ? { publishedPlayerIds: playerIds, publishedAt: now } : {}),
      ...(action === "unpublish" ? { publishedPlayerIds: null, publishedAt: null } : {}),
    };
    const [lineup] = await tx.insert(fixtureLineups)
      .values({ clubId: scope.clubId, fixtureId: scope.fixtureId, teamId: scope.teamId, ...patch })
      .onConflictDoUpdate({ target: [fixtureLineups.fixtureId, fixtureLineups.teamId], set: patch })
      .returning(lineupFields);
    await writeAuditLog(tx, {
      actorUserId: scope.coachId,
      clubId: scope.clubId,
      action: `fixture.lineup_${action}`,
      resourceType: "fixture",
      resourceId: scope.fixtureId,
      newValues: { teamId: scope.teamId, playerCount: playerIds.length },
    });
    return { ok: true, lineup } as const;
  });
}
