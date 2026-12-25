/**
 * Team and squad management for the Club Admin workspace.
 *
 * Every function takes an already-authorised clubId (resolved by
 * withClubAccess → requireClubAccess) and filters on it explicitly. Team
 * membership rows are history-preserving: a player leaving a squad closes
 * the row (status/leftAt) rather than deleting it, so past selections stay
 * auditable.
 */
import { and, asc, count, eq, inArray, isNull, sql } from "drizzle-orm";
import {
  clubMemberships,
  teamMemberships,
  teams,
  users,
} from "./schema/index.js";
import type { Db } from "./client.js";
import { writeAuditLog } from "./audit.js";

export const TEAM_STATUS_VALUES = ["active", "inactive", "archived"] as const;
export type TeamStatusValue = (typeof TEAM_STATUS_VALUES)[number];

export const TEAM_MEMBERSHIP_TYPES = ["player", "coach", "manager", "scorer", "volunteer"] as const;
export type TeamMembershipTypeValue = (typeof TEAM_MEMBERSHIP_TYPES)[number];

export interface TeamSummary {
  id: string;
  name: string;
  slug: string;
  ageGroup: string | null;
  description: string | null;
  status: TeamStatusValue;
  playerCount: number;
  coachCount: number;
}

/** Teams in a club with live roster counts (one query, no N+1). */
export async function listClubTeams(db: Db, clubId: string): Promise<TeamSummary[]> {
  const teamRows = await db
    .select({
      id: teams.id,
      name: teams.name,
      slug: teams.slug,
      ageGroup: teams.ageGroup,
      description: teams.description,
      status: teams.status,
    })
    .from(teams)
    .where(eq(teams.clubId, clubId))
    .orderBy(asc(teams.name));

  if (teamRows.length === 0) return [];

  const counts = await db
    .select({
      teamId: teamMemberships.teamId,
      membershipType: teamMemberships.membershipType,
      total: count(),
    })
    .from(teamMemberships)
    .where(
      and(
        eq(teamMemberships.clubId, clubId),
        eq(teamMemberships.status, "active"),
        inArray(
          teamMemberships.teamId,
          teamRows.map((t) => t.id),
        ),
      ),
    )
    .groupBy(teamMemberships.teamId, teamMemberships.membershipType);

  const byTeam = new Map<string, { player: number; coach: number }>();
  for (const row of counts) {
    const entry = byTeam.get(row.teamId) ?? { player: 0, coach: 0 };
    if (row.membershipType === "player") entry.player += Number(row.total);
    if (row.membershipType === "coach") entry.coach += Number(row.total);
    byTeam.set(row.teamId, entry);
  }

  return teamRows.map((team) => ({
    ...team,
    status: team.status as TeamStatusValue,
    playerCount: byTeam.get(team.id)?.player ?? 0,
    coachCount: byTeam.get(team.id)?.coach ?? 0,
  }));
}

export interface RosterEntry {
  teamMembershipId: string;
  userId: string;
  name: string;
  email: string;
  membershipType: string;
  jerseyNumber: number | null;
  joinedAt: Date;
}

/** Active roster for one team, scoped to the authorised club. */
export async function getTeamRoster(
  db: Db,
  clubId: string,
  teamId: string,
): Promise<RosterEntry[] | null> {
  const [team] = await db
    .select({ id: teams.id })
    .from(teams)
    .where(and(eq(teams.id, teamId), eq(teams.clubId, clubId)))
    .limit(1);
  if (!team) return null;

  const rows = await db
    .select({
      teamMembershipId: teamMemberships.id,
      userId: teamMemberships.userId,
      membershipType: teamMemberships.membershipType,
      jerseyNumber: teamMemberships.jerseyNumber,
      joinedAt: teamMemberships.joinedAt,
      firstName: users.firstName,
      lastName: users.lastName,
      displayName: users.displayName,
      email: users.email,
    })
    .from(teamMemberships)
    .innerJoin(users, eq(users.id, teamMemberships.userId))
    .where(
      and(
        eq(teamMemberships.clubId, clubId),
        eq(teamMemberships.teamId, teamId),
        eq(teamMemberships.status, "active"),
      ),
    )
    .orderBy(asc(users.lastName), asc(users.firstName));

  return rows.map((row) => ({
    teamMembershipId: row.teamMembershipId,
    userId: row.userId,
    name:
      row.displayName?.trim() ||
      [row.firstName, row.lastName].filter(Boolean).join(" ").trim() ||
      row.email,
    email: row.email,
    membershipType: row.membershipType,
    jerseyNumber: row.jerseyNumber,
    joinedAt: row.joinedAt,
  }));
}

/**
 * Club members eligible for a team picker: ACTIVE club memberships that are
 * not already on this team's active roster. This is what keeps the picker
 * honest — it can only ever offer people who belong to this club.
 */
export async function listAssignableTeamMembers(
  db: Db,
  clubId: string,
  teamId: string,
): Promise<Array<{ userId: string; name: string; email: string; membershipType: string }>> {
  const rows = await db
    .select({
      userId: clubMemberships.userId,
      membershipType: clubMemberships.membershipType,
      firstName: users.firstName,
      lastName: users.lastName,
      displayName: users.displayName,
      email: users.email,
    })
    .from(clubMemberships)
    .innerJoin(users, eq(users.id, clubMemberships.userId))
    .where(
      and(
        eq(clubMemberships.clubId, clubId),
        eq(clubMemberships.membershipStatus, "active"),
        sql`NOT EXISTS (
          SELECT 1 FROM team_memberships tm
          WHERE tm.team_id = ${teamId}
            AND tm.user_id = ${clubMemberships.userId}
            AND tm.status = 'active'
        )`,
      ),
    )
    .orderBy(asc(users.lastName), asc(users.firstName));

  return rows.map((row) => ({
    userId: row.userId,
    name:
      row.displayName?.trim() ||
      [row.firstName, row.lastName].filter(Boolean).join(" ").trim() ||
      row.email,
    email: row.email,
    membershipType: row.membershipType,
  }));
}

export type TeamWriteResult =
  | { ok: true; teamId: string }
  | { ok: false; code: "not_found" | "duplicate_slug" | "invalid_status" };

export interface TeamPatch {
  name?: string;
  ageGroup?: string | null;
  status?: string;
  description?: string | null;
}

/** Update a team's editable fields. Slug is derived from the name on rename. */
export async function updateClubTeam(
  db: Db,
  opts: { clubId: string; teamId: string; actorUserId: string; patch: TeamPatch },
): Promise<TeamWriteResult> {
  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(teams)
      .where(and(eq(teams.id, opts.teamId), eq(teams.clubId, opts.clubId)))
      .limit(1);
    if (!existing) return { ok: false, code: "not_found" } as const;

    const values: Record<string, unknown> = { updatedAt: new Date() };
    if (opts.patch.name !== undefined) {
      values.name = opts.patch.name;
      values.slug = opts.patch.name
        .toLowerCase()
        .normalize("NFKD")
        .replace(/[^\w\s-]/g, "")
        .trim()
        .replace(/[\s_-]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 110);
    }
    if (opts.patch.ageGroup !== undefined) values.ageGroup = opts.patch.ageGroup;
    if (opts.patch.description !== undefined) values.description = opts.patch.description;
    if (opts.patch.status !== undefined) {
      if (!TEAM_STATUS_VALUES.includes(opts.patch.status as TeamStatusValue)) {
        return { ok: false, code: "invalid_status" } as const;
      }
      values.status = opts.patch.status;
    }

    if (typeof values.slug === "string") {
      const [clash] = await tx
        .select({ id: teams.id })
        .from(teams)
        .where(
          and(
            eq(teams.clubId, opts.clubId),
            eq(teams.slug, values.slug),
            sql`${teams.id} <> ${opts.teamId}`,
          ),
        )
        .limit(1);
      if (clash) return { ok: false, code: "duplicate_slug" } as const;
    }

    await tx.update(teams).set(values).where(eq(teams.id, opts.teamId));
    await writeAuditLog(tx, {
      actorUserId: opts.actorUserId,
      clubId: opts.clubId,
      action: "team.updated",
      resourceType: "team",
      resourceId: opts.teamId,
      oldValues: { name: existing.name, ageGroup: existing.ageGroup, status: existing.status },
      newValues: values as Record<string, unknown>,
    });
    return { ok: true, teamId: opts.teamId } as const;
  });
}

export type RosterWriteResult =
  | { ok: true; teamMembershipId: string }
  | { ok: false; code: "not_found" | "not_a_club_member" | "invalid_type" };

/** Add a club member to a team. Re-joining after leaving reopens the row. */
export async function assignTeamMember(
  db: Db,
  opts: {
    clubId: string;
    teamId: string;
    userId: string;
    membershipType?: string;
    jerseyNumber?: number | null;
    actorUserId: string;
  },
): Promise<RosterWriteResult> {
  const membershipType = opts.membershipType ?? "player";
  if (!TEAM_MEMBERSHIP_TYPES.includes(membershipType as TeamMembershipTypeValue)) {
    return { ok: false, code: "invalid_type" } as const;
  }

  return db.transaction(async (tx) => {
    const [team] = await tx
      .select({ id: teams.id })
      .from(teams)
      .where(and(eq(teams.id, opts.teamId), eq(teams.clubId, opts.clubId)))
      .limit(1);
    if (!team) return { ok: false, code: "not_found" } as const;

    // The person must hold an ACTIVE membership in THIS club. A userId from
    // another tenant is refused here, not silently inserted.
    const [member] = await tx
      .select({ id: clubMemberships.id })
      .from(clubMemberships)
      .where(
        and(
          eq(clubMemberships.clubId, opts.clubId),
          eq(clubMemberships.userId, opts.userId),
          eq(clubMemberships.membershipStatus, "active"),
        ),
      )
      .limit(1);
    if (!member) return { ok: false, code: "not_a_club_member" } as const;

    const [open] = await tx
      .select({ id: teamMemberships.id })
      .from(teamMemberships)
      .where(
        and(
          eq(teamMemberships.teamId, opts.teamId),
          eq(teamMemberships.userId, opts.userId),
          eq(teamMemberships.status, "active"),
        ),
      )
      .limit(1);

    if (open) {
      await tx
        .update(teamMemberships)
        .set({
          membershipType,
          jerseyNumber: opts.jerseyNumber ?? null,
        })
        .where(eq(teamMemberships.id, open.id));
      return { ok: true, teamMembershipId: open.id } as const;
    }

    const [created] = await tx
      .insert(teamMemberships)
      .values({
        clubId: opts.clubId,
        teamId: opts.teamId,
        userId: opts.userId,
        membershipType,
        jerseyNumber: opts.jerseyNumber ?? null,
        status: "active",
        joinedAt: new Date(),
      })
      .returning({ id: teamMemberships.id });

    await writeAuditLog(tx, {
      actorUserId: opts.actorUserId,
      clubId: opts.clubId,
      action: "team.member_added",
      resourceType: "team",
      resourceId: opts.teamId,
      newValues: { userId: opts.userId, membershipType },
    });
    return { ok: true, teamMembershipId: created.id } as const;
  });
}

/** Close a roster row. History is preserved — nothing is deleted. */
export async function removeTeamMember(
  db: Db,
  opts: { clubId: string; teamId: string; userId: string; actorUserId: string },
): Promise<{ ok: boolean }> {
  return db.transaction(async (tx) => {
    const closed = await tx
      .update(teamMemberships)
      .set({ status: "left", leftAt: new Date() })
      .where(
        and(
          eq(teamMemberships.clubId, opts.clubId),
          eq(teamMemberships.teamId, opts.teamId),
          eq(teamMemberships.userId, opts.userId),
          eq(teamMemberships.status, "active"),
        ),
      )
      .returning({ id: teamMemberships.id });
    if (closed.length === 0) return { ok: false };
    await writeAuditLog(tx, {
      actorUserId: opts.actorUserId,
      clubId: opts.clubId,
      action: "team.member_removed",
      resourceType: "team",
      resourceId: opts.teamId,
      oldValues: { userId: opts.userId },
    });
    return { ok: true };
  });
}

/** Teams a given user belongs to inside one club (for the member detail view). */
export async function listTeamsForUser(
  db: Db,
  clubId: string,
  userId: string,
): Promise<Array<{ teamId: string; name: string; membershipType: string }>> {
  return db
    .select({
      teamId: teams.id,
      name: teams.name,
      membershipType: teamMemberships.membershipType,
    })
    .from(teamMemberships)
    .innerJoin(teams, eq(teams.id, teamMemberships.teamId))
    .where(
      and(
        eq(teamMemberships.clubId, clubId),
        eq(teamMemberships.userId, userId),
        eq(teamMemberships.status, "active"),
        isNull(teamMemberships.leftAt),
      ),
    )
    .orderBy(asc(teams.name));
}
