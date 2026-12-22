import { and, desc, eq, sql } from "drizzle-orm";
import {
  auditLogs,
  clubs,
  clubMemberships,
  membershipRoles,
  roles,
  users,
} from "./schema/index.js";
import type { Db } from "./client.js";

/**
 * Read model for the Club Admin overview.
 *
 * Everything is scoped by `clubId` (which the caller obtained from
 * requireClubAccess — this function never authorises anything itself).
 * The four headline counts are ONE aggregate query; the two lists are one
 * query each. No per-row lookups, no N+1, no client-side fan-out.
 *
 * Empty clubs return zeros and empty arrays — never sample or demo values.
 */

export interface ClubDashboardSummary {
  totalMembers: number;
  activeMembers: number;
  pendingMembers: number;
  suspendedMembers: number;
  pendingApplications: number;
  totalTeams: number;
  upcomingFixtures: number;
}

export interface RecentRegistration {
  membershipId: string;
  name: string;
  email: string | null;
  status: string;
  createdAt: Date;
}

export interface RecentActivity {
  id: string;
  action: string;
  actorName: string;
  createdAt: Date;
}

export interface ClubDashboardData {
  summary: ClubDashboardSummary;
  registrations: RecentRegistration[];
  activity: RecentActivity[];
}

function displayName(row: {
  displayName: string | null;
  firstName: string | null;
  lastName: string | null;
  email: string | null;
}): string {
  const address = row.email ?? "";
  if (row.displayName?.trim()) return row.displayName.trim();
  const full = `${row.firstName ?? ""} ${row.lastName ?? ""}`.trim();
  return full || address || "Unknown user";
}

export async function getClubDashboardData(
  db: Db,
  clubId: string,
  now: Date = new Date(),
): Promise<ClubDashboardData> {
  // One aggregate query: each count is conditional, so a club with no rows
  // still produces one row of zeros rather than an empty result.
  const rows = (await db.execute(sql`
    SELECT
      (SELECT COUNT(*)::int FROM club_memberships WHERE club_id = ${clubId}) AS total_members,
      (SELECT COUNT(*)::int FROM club_memberships
        WHERE club_id = ${clubId} AND membership_status = 'active') AS active_members,
      (SELECT COUNT(*)::int FROM club_memberships
        WHERE club_id = ${clubId} AND membership_status = 'pending') AS pending_members,
      (SELECT COUNT(*)::int FROM club_memberships
        WHERE club_id = ${clubId} AND membership_status = 'suspended') AS suspended_members,
      (SELECT COUNT(*)::int FROM registration_applications
        WHERE club_id = ${clubId} AND status = 'pending') AS pending_applications,
      (SELECT COUNT(*)::int FROM teams WHERE club_id = ${clubId}) AS total_teams,
      (SELECT COUNT(*)::int FROM fixtures
        WHERE club_id = ${clubId}
          AND scheduled_at >= ${now.toISOString()}::timestamptz
          AND fixture_status IN ('scheduled', 'rescheduled')) AS upcoming_fixtures
  `)) as unknown as Array<Record<string, number | null>>;

  const r = rows[0] ?? {};
  const num = (v: number | null | undefined): number => (typeof v === "number" ? v : 0);
  const summary: ClubDashboardSummary = {
    totalMembers: num(r.total_members),
    activeMembers: num(r.active_members),
    pendingMembers: num(r.pending_members),
    suspendedMembers: num(r.suspended_members),
    pendingApplications: num(r.pending_applications),
    totalTeams: num(r.total_teams),
    upcomingFixtures: num(r.upcoming_fixtures),
  };

  // Most recent membership creations, with names resolved by join.
  const registrationRows = await db
    .select({
      membershipId: clubMemberships.id,
      status: clubMemberships.membershipStatus,
      createdAt: clubMemberships.createdAt,
      displayName: users.displayName,
      firstName: users.firstName,
      lastName: users.lastName,
      email: users.email,
    })
    .from(clubMemberships)
    .innerJoin(users, eq(users.id, clubMemberships.userId))
    .where(eq(clubMemberships.clubId, clubId))
    .orderBy(desc(clubMemberships.createdAt))
    .limit(5);
  const registrations: RecentRegistration[] = registrationRows.map((row) => ({
    membershipId: row.membershipId,
    name: displayName(row),
    email: row.email,
    status: row.status,
    createdAt: new Date(row.createdAt),
  }));

  // Recent admin activity. Actors are a LEFT JOIN: an audit row whose actor
  // was removed still appears, labelled "System", rather than disappearing.
  const activityRows = await db
    .select({
      id: auditLogs.id,
      action: auditLogs.action,
      createdAt: auditLogs.createdAt,
      displayName: users.displayName,
      firstName: users.firstName,
      lastName: users.lastName,
      email: users.email,
    })
    .from(auditLogs)
    .leftJoin(users, eq(users.id, auditLogs.actorUserId))
    .where(eq(auditLogs.clubId, clubId))
    .orderBy(desc(auditLogs.createdAt))
    .limit(5);
  const activity: RecentActivity[] = activityRows.map((row) => ({
    id: row.id,
    action: row.action,
    actorName: row.email ? displayName(row) : "System",
    createdAt: new Date(row.createdAt),
  }));

  return { summary, registrations, activity };
}

/** Clubs the user belongs to ACTIVELY, with the profile fields the shell shows. */
export async function getUserClubs(
  db: Db,
  userId: string,
): Promise<
  Array<{
    id: string;
    name: string;
    slug: string;
    logoUrl: string | null;
    primaryColour: string | null;
    secondaryColour: string | null;
    membershipId: string;
  }>
> {
  const rows = await db
    .select({
      id: clubs.id,
      name: clubs.name,
      slug: clubs.slug,
      logoUrl: clubs.logoUrl,
      primaryColour: clubs.primaryColour,
      secondaryColour: clubs.secondaryColour,
      membershipId: clubMemberships.id,
    })
    .from(clubMemberships)
    .innerJoin(clubs, eq(clubs.id, clubMemberships.clubId))
    .where(
      and(
        eq(clubMemberships.userId, userId),
        eq(clubMemberships.membershipStatus, "active"),
      ),
    )
    .orderBy(clubs.name);
  return rows;
}

/** Roles for the active membership (used for the shell's role label only). */
export async function getWorkspaceRoleNames(
  db: Db,
  membershipId: string,
): Promise<string[]> {
  const rows = await db
    .select({ key: roles.key })
    .from(membershipRoles)
    .innerJoin(roles, eq(roles.id, membershipRoles.roleId))
    .where(eq(membershipRoles.membershipId, membershipId));
  return rows.map((r) => r.key);
}
