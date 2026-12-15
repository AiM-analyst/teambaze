import { and, asc, eq, isNull, or } from "drizzle-orm";
import { writeAuditLog } from "./audit.js";
import type { Db } from "./client.js";
import { isCoachOfSquad } from "./coach-management.js";
import { clubMemberships, fixtureRsvps, fixtures, teamMemberships, users } from "./schema/index.js";

export const AVAILABILITY_RESPONSES = ["available", "tentative", "unavailable"] as const;
export type AvailabilityResponse = (typeof AVAILABILITY_RESPONSES)[number];

export async function saveFixtureAvailability(db: Db, opts: {
  clubId: string;
  fixtureId: string;
  userId: string;
  response: AvailabilityResponse;
}): Promise<{ ok: true } | { ok: false; code: "not_found" | "responses_closed" }> {
  return db.transaction(async (tx) => {
    const [fixture] = await tx.select().from(fixtures)
      .where(and(eq(fixtures.id, opts.fixtureId), eq(fixtures.clubId, opts.clubId))).for("update");
    if (!fixture) return { ok: false, code: "not_found" } as const;

    const [player] = await tx.select({ id: teamMemberships.id }).from(teamMemberships)
      .innerJoin(clubMemberships, and(
        eq(clubMemberships.userId, teamMemberships.userId),
        eq(clubMemberships.clubId, teamMemberships.clubId),
        eq(clubMemberships.membershipStatus, "active"),
      ))
      .where(and(
        eq(teamMemberships.clubId, opts.clubId),
        eq(teamMemberships.userId, opts.userId),
        eq(teamMemberships.membershipType, "player"),
        eq(teamMemberships.status, "active"),
        isNull(teamMemberships.leftAt),
        or(
          fixture.homeTeamId ? eq(teamMemberships.teamId, fixture.homeTeamId) : undefined,
          fixture.awayTeamId ? eq(teamMemberships.teamId, fixture.awayTeamId) : undefined,
        ),
      )).limit(1);
    if (!player || (!fixture.homeTeamId && !fixture.awayTeamId)) {
      return { ok: false, code: "not_found" } as const;
    }

    const now = new Date();
    if (
      (fixture.fixtureStatus !== "scheduled" && fixture.fixtureStatus !== "rescheduled") ||
      !fixture.scheduledAt || fixture.scheduledAt <= now
    ) return { ok: false, code: "responses_closed" } as const;

    const values = { rsvpStatus: opts.response, respondedAt: now, updatedAt: now };
    await tx.insert(fixtureRsvps)
      .values({ clubId: opts.clubId, fixtureId: opts.fixtureId, userId: opts.userId, ...values })
      .onConflictDoUpdate({ target: [fixtureRsvps.fixtureId, fixtureRsvps.userId], set: values });
    await writeAuditLog(tx, {
      actorUserId: opts.userId,
      clubId: opts.clubId,
      action: "fixture.availability_updated",
      resourceType: "fixture",
      resourceId: opts.fixtureId,
      newValues: { status: opts.response },
    });
    return { ok: true } as const;
  });
}

export async function listCoachFixtureAvailability(db: Db, opts: {
  clubId: string;
  fixtureId: string;
  teamId: string;
  coachId: string;
}) {
  if (!(await isCoachOfSquad(db, opts.clubId, opts.coachId, opts.teamId))) return [];
  return getFixtureSquadPlayers(db, opts);
}

/** Fixture-scoped roster fields for already authorized internal callers. */
export async function getFixtureSquadPlayers(
  db: Pick<Db, "selectDistinct">,
  opts: { clubId: string; fixtureId: string; teamId: string },
) {
  const rows = await db.selectDistinct({
    userId: teamMemberships.userId,
    firstName: users.firstName,
    lastName: users.lastName,
    displayName: users.displayName,
    response: fixtureRsvps.rsvpStatus,
  }).from(fixtures)
    .innerJoin(teamMemberships, and(
      eq(teamMemberships.clubId, fixtures.clubId),
      eq(teamMemberships.teamId, opts.teamId),
      eq(teamMemberships.membershipType, "player"),
      eq(teamMemberships.status, "active"),
      isNull(teamMemberships.leftAt),
    ))
    .innerJoin(clubMemberships, and(
      eq(clubMemberships.userId, teamMemberships.userId),
      eq(clubMemberships.clubId, teamMemberships.clubId),
      eq(clubMemberships.membershipStatus, "active"),
    ))
    .innerJoin(users, eq(users.id, teamMemberships.userId))
    .leftJoin(fixtureRsvps, and(
      eq(fixtureRsvps.fixtureId, fixtures.id),
      eq(fixtureRsvps.clubId, fixtures.clubId),
      eq(fixtureRsvps.userId, teamMemberships.userId),
    ))
    .where(and(
      eq(fixtures.id, opts.fixtureId),
      eq(fixtures.clubId, opts.clubId),
      or(eq(fixtures.homeTeamId, opts.teamId), eq(fixtures.awayTeamId, opts.teamId)),
    )).orderBy(asc(users.lastName), asc(users.firstName));

  return rows.map(({ userId, displayName, firstName, lastName, response }) => ({
    userId,
    name: displayName?.trim() || [firstName, lastName].filter(Boolean).join(" ").trim() || "Player",
    response: response ?? "pending",
  }));
}
