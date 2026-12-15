/**
 * Player Portal data layer.
 *
 * SCOPE RULE (binding): every function takes BOTH `clubId` and `userId` and
 * filters every query on both. A player sees only their OWN data — their club
 * membership, player profile, team memberships, fixtures, training sessions,
 * attendance marks and invoices. A crafted clubId or invoiceId in a request
 * can never widen what a player can read, because nothing here queries by an
 * id supplied from the client at all.
 *
 * HONESTY RULE: this module only reads tables that exist. Performance stats
 * (batting average, dismissals, fitness), home address, medical notes and
 * gate-scanning integrations have no backing tables and are deliberately not
 * invented here — the UI renders honest empty states for them.
 */
import { and, asc, desc, eq, gte, inArray, isNull, lt, or, sql } from "drizzle-orm";
import {
  attendanceRecords,
  clubMemberships,
  competitionEntries,
  competitionStandings,
  competitions,
  financialCategories,
  fixtureRsvps,
  fixtures,
  invoices,
  notifications,
  payments,
  playerInjuryRecords,
  playerPerformanceStats,
  playerProfiles,
  seasons,
  teamMemberships,
  teams,
  trainingSessions,
  users,
  venues,
} from "./schema/index.js";
import type { Db } from "./client.js";

/** The membership type that marks a player assignment on a team. */
export const PLAYER_MEMBERSHIP_TYPE = "player";

/** Invoice statuses that mean money is still owed by the member. */
const OUTSTANDING_INVOICE_STATUSES = ["issued", "partially_paid", "overdue"] as const;

export interface PlayerTeam {
  teamId: string;
  name: string;
  slug: string;
  jerseyNumber: number | null;
  joinedAt: Date;
}

export interface PlayerFixture {
  fixtureId: string;
  opponent: string;
  isHome: boolean;
  scheduledAt: Date | null;
  venueName: string | null;
  seasonName: string | null;
  fixtureStatus: string;
}

export interface PlayerTrainingSession {
  sessionId: string;
  title: string;
  startsAt: Date;
  endsAt: Date | null;
  venueName: string | null;
  teamName: string | null;
}

export interface PlayerAttendanceSummary {
  present: number;
  late: number;
  absent: number;
  excused: number;
  /** Total marked records. */
  total: number;
  /** (present + late) / total, 0–100. Null when nothing has been marked. */
  attendedRate: number | null;
}

export interface PlayerFinanceSummary {
  outstandingCount: number;
  /** Sum of (amountDue − amountPaid) over outstanding invoices, minor units. */
  outstandingMinor: number;
  currency: string | null;
  paidCount: number;
}

export interface PlayerNotice {
  id: string;
  subject: string | null;
  body: string | null;
  createdAt: Date;
}

export interface PlayerTrainingEntry {
  sessionId: string;
  title: string;
  startsAt: Date;
  endsAt: Date | null;
  venueName: string | null;
  teamName: string | null;
  /** The player's own mark, when one exists. */
  myAttendanceStatus: string | null;
  /** True once the session's start time has passed. */
  past: boolean;
}

export interface PlayerTrainingCalendar {
  upcoming: PlayerTrainingEntry[];
  recentPast: PlayerTrainingEntry[];
}

export interface PlayerPortalSummary {
  /** Club membership row (newest), or null when the user has none in this club. */
  membership: {
    membershipNumber: string | null;
    membershipStatus: string;
    membershipType: string;
    joinedAt: Date | null;
    approvedAt: Date | null;
  } | null;
  profile: {
    dateOfBirth: string | null;
    playerNumber: string | null;
    dominantHand: string | null;
    playingPosition: string | null;
    emergencyContactReference: string | null;
  } | null;
  contact: {
    email: string;
    phoneNumber: string | null;
  };
  teams: PlayerTeam[];
  upcomingFixtures: PlayerFixture[];
  nextFixture: PlayerFixture | null;
  upcomingTraining: PlayerTrainingSession[];
  attendance: PlayerAttendanceSummary;
  finance: PlayerFinanceSummary;
  notices: PlayerNotice[];
}

/**
 * Everything the Player Portal screens render, in one round trip.
 * Fixtures/training are scoped to the user's active team memberships; when
 * the user belongs to no team, only club-level rows (teamId null) apply.
 */
export async function getPlayerPortalSummary(
  db: Db,
  clubId: string,
  userId: string,
): Promise<PlayerPortalSummary> {
  const now = new Date();

  const [membershipRows, profileRows, contactRows, teamRows] = await Promise.all([
    db
      .select({
        membershipNumber: clubMemberships.membershipNumber,
        membershipStatus: clubMemberships.membershipStatus,
        membershipType: clubMemberships.membershipType,
        joinedAt: clubMemberships.joinedAt,
        approvedAt: clubMemberships.approvedAt,
      })
      .from(clubMemberships)
      .where(
        and(eq(clubMemberships.clubId, clubId), eq(clubMemberships.userId, userId)),
      )
      .orderBy(desc(clubMemberships.createdAt))
      .limit(1),
    db
      .select({
        dateOfBirth: playerProfiles.dateOfBirth,
        playerNumber: playerProfiles.playerNumber,
        dominantHand: playerProfiles.dominantHand,
        playingPosition: playerProfiles.playingPosition,
        emergencyContactReference: playerProfiles.emergencyContactReference,
      })
      .from(playerProfiles)
      .where(
        and(eq(playerProfiles.userId, userId), eq(playerProfiles.clubId, clubId)),
      )
      .limit(1),
    db
      .select({ email: users.email, phoneNumber: users.phoneNumber })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1),
    db
      .select({
        teamId: teams.id,
        name: teams.name,
        slug: teams.slug,
        jerseyNumber: teamMemberships.jerseyNumber,
        joinedAt: teamMemberships.joinedAt,
      })
      .from(teamMemberships)
      .innerJoin(teams, eq(teams.id, teamMemberships.teamId))
      .where(
        and(
          eq(teamMemberships.clubId, clubId),
          eq(teamMemberships.userId, userId),
          eq(teamMemberships.membershipType, PLAYER_MEMBERSHIP_TYPE),
          eq(teamMemberships.status, "active"),
          isNull(teamMemberships.leftAt),
        ),
      )
      .orderBy(asc(teams.name)),
  ]);

  const teamsList: PlayerTeam[] = teamRows.map((row) => ({
    teamId: row.teamId,
    name: row.name,
    slug: row.slug,
    jerseyNumber: row.jerseyNumber,
    joinedAt: row.joinedAt,
  }));
  const myTeamIds = teamsList.map((t) => t.teamId);

  // Team-scoped predicate: rows for my teams, plus club-level rows (no team).
  const teamScope = myTeamIds.length
    ? or(inArray(fixtures.homeTeamId, myTeamIds), inArray(fixtures.awayTeamId, myTeamIds))
    : sql`false`;

  const [fixtureRows, trainingRows] = await Promise.all([
    myTeamIds.length
      ? db
          .select({
            fixtureId: fixtures.id,
            homeTeamId: fixtures.homeTeamId,
            awayTeamId: fixtures.awayTeamId,
            opponentName: fixtures.opponentName,
            scheduledAt: fixtures.scheduledAt,
            venueName: venues.name,
            seasonName: seasons.name,
            fixtureStatus: fixtures.fixtureStatus,
          })
          .from(fixtures)
          .leftJoin(venues, eq(fixtures.venueId, venues.id))
          .leftJoin(seasons, eq(fixtures.seasonId, seasons.id))
          .where(
            and(
              eq(fixtures.clubId, clubId),
              eq(fixtures.fixtureStatus, "scheduled"),
              gte(fixtures.scheduledAt, now),
              teamScope,
            ),
          )
          .orderBy(asc(fixtures.scheduledAt))
          .limit(5)
      : Promise.resolve([]),
    db
      .select({
        sessionId: trainingSessions.id,
        title: trainingSessions.title,
        startsAt: trainingSessions.startsAt,
        endsAt: trainingSessions.endsAt,
        venueName: venues.name,
        teamName: teams.name,
      })
      .from(trainingSessions)
      .leftJoin(venues, eq(trainingSessions.venueId, venues.id))
      .leftJoin(teams, eq(trainingSessions.teamId, teams.id))
      .where(
        and(
          eq(trainingSessions.clubId, clubId),
          gte(trainingSessions.startsAt, now),
          myTeamIds.length
            ? or(inArray(trainingSessions.teamId, myTeamIds), isNull(trainingSessions.teamId))
            : isNull(trainingSessions.teamId),
        ),
      )
      .orderBy(asc(trainingSessions.startsAt))
      .limit(3),
  ]);

  // Resolve opponent names in one query (no N+1 per fixture).
  const opponentTeamIds = fixtureRows
    .map((row) => {
      const isHome = myTeamIds.includes(row.homeTeamId ?? "");
      return isHome ? row.awayTeamId : row.homeTeamId;
    })
    .filter((id): id is string => Boolean(id));
  const opponentNames = opponentTeamIds.length
    ? await db
        .select({ id: teams.id, name: teams.name })
        .from(teams)
        .where(and(eq(teams.clubId, clubId), inArray(teams.id, opponentTeamIds)))
    : [];
  const nameById = new Map(opponentNames.map((t) => [t.id, t.name]));

  const upcomingFixtures: PlayerFixture[] = fixtureRows.map((row) => {
    const isHome = myTeamIds.includes(row.homeTeamId ?? "");
    const opponentId = isHome ? row.awayTeamId : row.homeTeamId;
    return {
      fixtureId: row.fixtureId,
      opponent: (opponentId && nameById.get(opponentId)) || row.opponentName || "Opponent to be confirmed",
      isHome,
      scheduledAt: row.scheduledAt,
      venueName: row.venueName,
      seasonName: row.seasonName,
      fixtureStatus: row.fixtureStatus,
    };
  });

  const attendanceRows = await db
    .select({
      status: attendanceRecords.attendanceStatus,
      total: sql<number>`count(*)::int`,
    })
    .from(attendanceRecords)
    .innerJoin(trainingSessions, eq(attendanceRecords.sessionId, trainingSessions.id))
    .where(
      and(
        eq(attendanceRecords.clubId, clubId),
        eq(attendanceRecords.userId, userId),
        eq(trainingSessions.clubId, clubId),
      ),
    )
    .groupBy(attendanceRecords.attendanceStatus);

  const countOf = (status: string) =>
    attendanceRows.find((r) => r.status === status)?.total ?? 0;
  const present = countOf("present");
  const late = countOf("late");
  const absent = countOf("absent");
  const excused = countOf("excused");
  const markedTotal = present + late + absent + excused;
  const attendance: PlayerAttendanceSummary = {
    present,
    late,
    absent,
    excused,
    total: markedTotal,
    attendedRate: markedTotal ? Math.round(((present + late) / markedTotal) * 1000) / 10 : null,
  };

  const financeRows = await db
    .select({
      status: invoices.status,
      currency: invoices.currency,
      count: sql<number>`count(*)::int`,
      owed: sql<number>`coalesce(sum(${invoices.amountDue} - ${invoices.amountPaid}), 0)::int`,
    })
    .from(invoices)
    .where(
      and(
        eq(invoices.clubId, clubId),
        eq(invoices.billedUserId, userId),
      ),
    )
    .groupBy(invoices.status, invoices.currency);

  const outstanding = financeRows.filter((r) =>
    (OUTSTANDING_INVOICE_STATUSES as readonly string[]).includes(r.status),
  );
  const finance: PlayerFinanceSummary = {
    outstandingCount: outstanding.reduce((sum, r) => sum + r.count, 0),
    outstandingMinor: outstanding.reduce((sum, r) => sum + r.owed, 0),
    currency: financeRows[0]?.currency ?? null,
    paidCount: financeRows.find((r) => r.status === "paid")?.count ?? 0,
  };

  const noticeRows = await db
    .select({
      id: notifications.id,
      subject: notifications.subject,
      body: notifications.body,
      createdAt: notifications.createdAt,
    })
    .from(notifications)
    .where(
      and(
        eq(notifications.userId, userId),
        eq(notifications.clubId, clubId),
      ),
    )
    .orderBy(desc(notifications.createdAt))
    .limit(4);

  const contact = contactRows[0] ?? { email: "", phoneNumber: null };

  return {
    membership: membershipRows[0] ?? null,
    profile: profileRows[0] ?? null,
    contact: { email: contact.email, phoneNumber: contact.phoneNumber },
    teams: teamsList,
    upcomingFixtures,
    nextFixture: upcomingFixtures[0] ?? null,
    upcomingTraining: trainingRows.map((row) => ({
      sessionId: row.sessionId,
      title: row.title,
      startsAt: row.startsAt,
      endsAt: row.endsAt,
      venueName: row.venueName,
      teamName: row.teamName,
    })),
    attendance,
    finance,
    notices: noticeRows.map((row) => ({
      id: row.id,
      subject: row.subject,
      body: row.body,
      createdAt: row.createdAt,
    })),
  };
}

/**
 * Training calendar for the Training Calendar screen: the player's upcoming
 * sessions (with their own marks where one exists) plus recent past sessions
 * for the attendance history. Scoped to the caller's own userId throughout.
 */
export async function getPlayerTrainingCalendar(
  db: Db,
  clubId: string,
  userId: string,
): Promise<PlayerTrainingCalendar> {
  const now = new Date();

  // My active team ids — same rule as getPlayerPortalSummary.
  const teamRows = await db
    .select({ teamId: teamMemberships.teamId })
    .from(teamMemberships)
    .where(
      and(
        eq(teamMemberships.clubId, clubId),
        eq(teamMemberships.userId, userId),
        eq(teamMemberships.membershipType, PLAYER_MEMBERSHIP_TYPE),
        eq(teamMemberships.status, "active"),
        isNull(teamMemberships.leftAt),
      ),
    );
  const myTeamIds = teamRows.map((r) => r.teamId);
  const teamScope = myTeamIds.length
    ? or(inArray(trainingSessions.teamId, myTeamIds), isNull(trainingSessions.teamId))
    : isNull(trainingSessions.teamId);

  const [upcomingRows, pastRows] = await Promise.all([
    db
      .select({
        sessionId: trainingSessions.id,
        title: trainingSessions.title,
        startsAt: trainingSessions.startsAt,
        endsAt: trainingSessions.endsAt,
        venueName: venues.name,
        teamName: teams.name,
        sessionStatus: trainingSessions.sessionStatus,
      })
      .from(trainingSessions)
      .leftJoin(venues, eq(trainingSessions.venueId, venues.id))
      .leftJoin(teams, eq(trainingSessions.teamId, teams.id))
      .where(
        and(
          eq(trainingSessions.clubId, clubId),
          gte(trainingSessions.startsAt, now),
          teamScope,
        ),
      )
      .orderBy(asc(trainingSessions.startsAt))
      .limit(12),
    db
      .select({
        sessionId: trainingSessions.id,
        title: trainingSessions.title,
        startsAt: trainingSessions.startsAt,
        endsAt: trainingSessions.endsAt,
        venueName: venues.name,
        teamName: teams.name,
        sessionStatus: trainingSessions.sessionStatus,
      })
      .from(trainingSessions)
      .leftJoin(venues, eq(trainingSessions.venueId, venues.id))
      .leftJoin(teams, eq(trainingSessions.teamId, teams.id))
      .where(
        and(
          eq(trainingSessions.clubId, clubId),
          lt(trainingSessions.startsAt, now),
          teamScope,
        ),
      )
      .orderBy(desc(trainingSessions.startsAt))
      .limit(10),
  ]);

  // My marks for exactly these sessions, in one query.
  const allIds = [...upcomingRows, ...pastRows].map((r) => r.sessionId);
  const markRows = allIds.length
    ? await db
        .select({
          sessionId: attendanceRecords.sessionId,
          status: attendanceRecords.attendanceStatus,
        })
        .from(attendanceRecords)
        .where(
          and(
            eq(attendanceRecords.clubId, clubId),
            eq(attendanceRecords.userId, userId),
            inArray(attendanceRecords.sessionId, allIds),
          ),
        )
    : [];
  const markBySession = new Map(markRows.map((r) => [r.sessionId, r.status]));

  const toEntry = (
    row: (typeof upcomingRows)[number],
  ): PlayerTrainingEntry => ({
    sessionId: row.sessionId,
    title: row.title,
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    venueName: row.venueName,
    teamName: row.teamName,
    myAttendanceStatus: markBySession.get(row.sessionId) ?? null,
    past: row.sessionStatus === "completed" || row.startsAt < now,
  });

  return {
    upcoming: upcomingRows.map(toEntry),
    recentPast: pastRows.map(toEntry),
  };
}

/** My active team ids (same rule as everywhere else in this module). */
async function myActiveTeamIds(db: Db, clubId: string, userId: string): Promise<string[]> {
  const rows = await db
    .select({ teamId: teamMemberships.teamId })
    .from(teamMemberships)
    .where(
      and(
        eq(teamMemberships.clubId, clubId),
        eq(teamMemberships.userId, userId),
        eq(teamMemberships.membershipType, PLAYER_MEMBERSHIP_TYPE),
        eq(teamMemberships.status, "active"),
        isNull(teamMemberships.leftAt),
      ),
    );
  return rows.map((r) => r.teamId);
}

/** ---- Fixture details (Match Center) ---- */

export interface PlayerFixtureDetail {
  fixtureId: string;
  fixtureStatus: string;
  scheduledAt: Date | null;
  venueName: string | null;
  seasonName: string | null;
  homeTeamId: string | null;
  homeTeamName: string | null;
  awayTeamId: string | null;
  awayTeamName: string | null;
  homeScore: string | null;
  awayScore: string | null;
  resultSummary: string | null;
  /** The caller's own team in this fixture, or null. */
  myTeamId: string | null;
}

/**
 * One fixture for the Match Center screen. SCOPING: a fixture id supplied by
 * the client can only ever resolve to a row when (a) it belongs to the
 * caller's club AND (b) one of its teams is a team the caller actively plays
 * for. Anything else returns null — a crafted id never widens the read.
 */
export async function getPlayerFixtureDetail(
  db: Db,
  clubId: string,
  userId: string,
  fixtureId: string,
): Promise<PlayerFixtureDetail | null> {
  const myTeamIds = await myActiveTeamIds(db, clubId, userId);
  if (!myTeamIds.length) return null;

  const rows = await db
    .select({
      fixtureId: fixtures.id,
      fixtureStatus: fixtures.fixtureStatus,
      scheduledAt: fixtures.scheduledAt,
      venueName: venues.name,
      seasonName: seasons.name,
      homeTeamId: fixtures.homeTeamId,
      awayTeamId: fixtures.awayTeamId,
      opponentName: fixtures.opponentName,
      homeScore: fixtures.homeScore,
      awayScore: fixtures.awayScore,
      resultSummary: fixtures.resultSummary,
    })
    .from(fixtures)
    .leftJoin(venues, eq(fixtures.venueId, venues.id))
    .leftJoin(seasons, eq(fixtures.seasonId, seasons.id))
    .where(and(eq(fixtures.id, fixtureId), eq(fixtures.clubId, clubId)))
    .limit(1);
  const row = rows[0];
  if (!row) return null;

  const myTeamId = myTeamIds.includes(row.homeTeamId ?? "")
    ? row.homeTeamId
    : myTeamIds.includes(row.awayTeamId ?? "")
      ? row.awayTeamId
      : null;
  if (!myTeamId) return null;

  const teamIds = [row.homeTeamId, row.awayTeamId].filter(
    (id): id is string => Boolean(id),
  );
  const teamRows = teamIds.length
    ? await db
        .select({ id: teams.id, name: teams.name })
        .from(teams)
        .where(and(eq(teams.clubId, clubId), inArray(teams.id, teamIds)))
    : [];
  const nameById = new Map(teamRows.map((t) => [t.id, t.name]));

  return {
    fixtureId: row.fixtureId,
    fixtureStatus: row.fixtureStatus,
    scheduledAt: row.scheduledAt,
    venueName: row.venueName,
    seasonName: row.seasonName,
    homeTeamId: row.homeTeamId,
    homeTeamName: row.homeTeamId ? nameById.get(row.homeTeamId) ?? null : row.opponentName,
    awayTeamId: row.awayTeamId,
    awayTeamName: row.awayTeamId ? nameById.get(row.awayTeamId) ?? null : row.opponentName,
    homeScore: row.fixtureStatus === "completed" ? row.homeScore : null,
    awayScore: row.fixtureStatus === "completed" ? row.awayScore : null,
    resultSummary: row.fixtureStatus === "completed" ? row.resultSummary : null,
    myTeamId,
  };
}

/** ---- Attendance history ---- */

export interface PlayerAttendanceEntry {
  recordId: string;
  sessionId: string;
  title: string;
  startsAt: Date;
  venueName: string | null;
  teamName: string | null;
  status: string;
  notes: string | null;
  markedAt: Date;
}

export interface PlayerAttendanceHistory {
  entries: PlayerAttendanceEntry[];
  summary: PlayerAttendanceSummary;
  /** Consecutive present/late marks, newest first. */
  streak: number;
}

/** The player's own attendance ledger: every mark they hold, newest first. */
export async function getPlayerAttendanceHistory(
  db: Db,
  clubId: string,
  userId: string,
): Promise<PlayerAttendanceHistory> {
  const rows = await db
    .select({
      recordId: attendanceRecords.id,
      sessionId: attendanceRecords.sessionId,
      title: trainingSessions.title,
      startsAt: trainingSessions.startsAt,
      venueName: venues.name,
      teamName: teams.name,
      status: attendanceRecords.attendanceStatus,
      notes: attendanceRecords.notes,
      markedAt: attendanceRecords.markedAt,
    })
    .from(attendanceRecords)
    .innerJoin(trainingSessions, eq(attendanceRecords.sessionId, trainingSessions.id))
    .leftJoin(venues, eq(trainingSessions.venueId, venues.id))
    .leftJoin(teams, eq(trainingSessions.teamId, teams.id))
    .where(
      and(
        eq(attendanceRecords.clubId, clubId),
        eq(attendanceRecords.userId, userId),
      ),
    )
    .orderBy(desc(trainingSessions.startsAt))
    .limit(50);

  const counts = await db
    .select({
      status: attendanceRecords.attendanceStatus,
      total: sql<number>`count(*)::int`,
    })
    .from(attendanceRecords)
    .where(
      and(eq(attendanceRecords.clubId, clubId), eq(attendanceRecords.userId, userId)),
    )
    .groupBy(attendanceRecords.attendanceStatus);

  const countOf = (status: string) => counts.find((r) => r.status === status)?.total ?? 0;
  const present = countOf("present");
  const late = countOf("late");
  const absent = countOf("absent");
  const excused = countOf("excused");
  const markedTotal = present + late + absent + excused;

  let streak = 0;
  for (const entry of rows) {
    if (entry.status === "absent") break;
    if (entry.status === "present" || entry.status === "late") streak += 1;
    // excused neither counts nor breaks the run
  }

  return {
    entries: rows.map((r) => ({
      recordId: r.recordId,
      sessionId: r.sessionId,
      title: r.title,
      startsAt: r.startsAt,
      venueName: r.venueName,
      teamName: r.teamName,
      status: r.status,
      notes: r.notes,
      markedAt: r.markedAt,
    })),
    summary: {
      present,
      late,
      absent,
      excused,
      total: markedTotal,
      attendedRate: markedTotal ? Math.round(((present + late) / markedTotal) * 1000) / 10 : null,
    },
    streak,
  };
}

/** ---- Announcements ---- */

/** The player's own notices, newest first. */
export async function getPlayerNotices(
  db: Db,
  clubId: string,
  userId: string,
  limit = 25,
): Promise<PlayerNotice[]> {
  const rows = await db
    .select({
      id: notifications.id,
      subject: notifications.subject,
      body: notifications.body,
      createdAt: notifications.createdAt,
    })
    .from(notifications)
    .where(
      and(eq(notifications.userId, userId), eq(notifications.clubId, clubId), eq(notifications.channel, "in_app")),
    )
    .orderBy(desc(notifications.createdAt))
    .limit(limit);
  return rows.map((r) => ({
    id: r.id,
    subject: r.subject,
    body: r.body,
    createdAt: r.createdAt,
  }));
}

/** ---- Payments ---- */

export interface PlayerInvoiceEntry {
  reason: string | null;
  invoiceId: string;
  invoiceNumber: string;
  categoryName: string | null;
  status: string;
  currency: string;
  amountDue: number;
  amountPaid: number;
  issuedAt: Date | null;
  dueAt: Date | null;
}

export interface PlayerPaymentEntry {
  reason: string | null;
  paymentId: string;
  amountMinor: number;
  status: string;
  method: string;
  receivedAt: Date | null;
  createdAt: Date;
}

export interface PlayerPaymentsSummary {
  invoices: PlayerInvoiceEntry[];
  payments: PlayerPaymentEntry[];
  outstandingMinor: number;
  currency: string | null;
}

/** Every invoice and payment recorded against the caller — nothing else. */
export async function getPlayerPayments(
  db: Db,
  clubId: string,
  userId: string,
): Promise<PlayerPaymentsSummary> {
  const [invoiceRows, paymentRows] = await Promise.all([
    db
      .select({
        invoiceId: invoices.id,
        invoiceNumber: invoices.invoiceNumber,
        reason: invoices.reason,
        categoryName: financialCategories.name,
        status: invoices.status,
        currency: invoices.currency,
        amountDue: invoices.amountDue,
        amountPaid: invoices.amountPaid,
        issuedAt: invoices.issuedAt,
        dueAt: invoices.dueAt,
      })
      .from(invoices)
      .leftJoin(financialCategories, eq(invoices.categoryId, financialCategories.id))
      .where(
        and(eq(invoices.clubId, clubId), eq(invoices.billedUserId, userId)),
      )
      .orderBy(desc(invoices.issuedAt))
      .limit(50),
    db
      .select({
        paymentId: payments.id,
        reason: payments.reason,
        amountMinor: payments.amount,
        status: payments.status,
        method: payments.method,
        receivedAt: payments.receivedAt,
        createdAt: payments.createdAt,
      })
      .from(payments)
      .where(and(eq(payments.clubId, clubId), eq(payments.payerUserId, userId)))
      .orderBy(desc(payments.createdAt))
      .limit(25),
  ]);

  const OUTSTANDING = ["issued", "partially_paid", "overdue"];
  const outstandingMinor = invoiceRows
    .filter((r) => OUTSTANDING.includes(r.status))
    .reduce((sum, r) => sum + Math.max(r.amountDue - r.amountPaid, 0), 0);

  return {
    invoices: invoiceRows.map((r) => ({ ...r })),
    payments: paymentRows.map((r) => ({ ...r })),
    outstandingMinor,
    currency: invoiceRows[0]?.currency ?? null,
  };
}

/* ------------------------------------------------------------------ */
/* Performance, injury status, RSVP and standings (migration 0008)     */
/* ------------------------------------------------------------------ */

export interface PlayerPerfRow {
  statId: string;
  fixtureId: string | null;
  appearances: number;
  minutesPlayed: number | null;
  metrics: Record<string, number | string>;
  recordedAt: Date;
}

export interface PlayerInjuryStatus {
  /** Human label only — diagnosis detail stays behind staff permissions. */
  status: "active" | "recovering" | "cleared" | null;
  expectedReturnDate: string | null;
}

export interface PlayerPerformanceSummary {
  season: PlayerPerfRow | null;
  recent: PlayerPerfRow[];
  injury: PlayerInjuryStatus;
}

/** The player's OWN performance figures + their own injury status label. */
export async function getPlayerPerformanceSummary(
  db: Db,
  clubId: string,
  userId: string,
): Promise<PlayerPerformanceSummary> {
  const [seasonRows, recentRows, injuryRows] = await Promise.all([
    db
      .select({
        statId: playerPerformanceStats.id,
        fixtureId: playerPerformanceStats.fixtureId,
        appearances: playerPerformanceStats.appearances,
        minutesPlayed: playerPerformanceStats.minutesPlayed,
        metrics: playerPerformanceStats.metrics,
        recordedAt: playerPerformanceStats.recordedAt,
      })
      .from(playerPerformanceStats)
      .where(
        and(
          eq(playerPerformanceStats.clubId, clubId),
          eq(playerPerformanceStats.userId, userId),
          isNull(playerPerformanceStats.fixtureId),
        ),
      )
      .orderBy(desc(playerPerformanceStats.recordedAt))
      .limit(1),
    db
      .select({
        statId: playerPerformanceStats.id,
        fixtureId: playerPerformanceStats.fixtureId,
        appearances: playerPerformanceStats.appearances,
        minutesPlayed: playerPerformanceStats.minutesPlayed,
        metrics: playerPerformanceStats.metrics,
        recordedAt: playerPerformanceStats.recordedAt,
      })
      .from(playerPerformanceStats)
      .where(
        and(
          eq(playerPerformanceStats.clubId, clubId),
          eq(playerPerformanceStats.userId, userId),
          sql`${playerPerformanceStats.fixtureId} is not null`,
        ),
      )
      .orderBy(desc(playerPerformanceStats.recordedAt))
      .limit(5),
    db
      .select({
        status: playerInjuryRecords.status,
        expectedReturnDate: playerInjuryRecords.expectedReturnDate,
      })
      .from(playerInjuryRecords)
      .where(
        and(
          eq(playerInjuryRecords.clubId, clubId),
          eq(playerInjuryRecords.userId, userId),
        ),
      )
      .orderBy(desc(playerInjuryRecords.createdAt))
      .limit(1),
  ]);

  const injury = injuryRows[0] ?? null;
  return {
    season: seasonRows[0]
      ? { ...seasonRows[0], metrics: seasonRows[0].metrics ?? {} }
      : null,
    recent: recentRows.map((r) => ({ ...r, metrics: r.metrics ?? {} })),
    injury: {
      status: injury?.status ?? null,
      expectedReturnDate: injury?.expectedReturnDate ?? null,
    },
  };
}

export interface PlayerFixtureRsvp {
  fixtureId: string;
  rsvpStatus: string;
  note: string | null;
  respondedAt: Date | null;
}

/** The player's own RSVP for one of their teams' fixtures (null = not answered). */
export async function getPlayerFixtureRsvp(
  db: Db,
  clubId: string,
  userId: string,
  fixtureId: string,
): Promise<PlayerFixtureRsvp | null> {
  const rows = await db
    .select({
      fixtureId: fixtureRsvps.fixtureId,
      rsvpStatus: fixtureRsvps.rsvpStatus,
      note: fixtureRsvps.note,
      respondedAt: fixtureRsvps.respondedAt,
    })
    .from(fixtureRsvps)
    .where(
      and(
        eq(fixtureRsvps.clubId, clubId),
        eq(fixtureRsvps.userId, userId),
        eq(fixtureRsvps.fixtureId, fixtureId),
      ),
    )
    .limit(1);
  return rows[0] ? { ...rows[0] } : null;
}

export interface PlayerStandingRow {
  teamId: string;
  teamName: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  scoredFor: number;
  scoredAgainst: number;
  points: number;
  position: number | null;
  isMyTeam: boolean;
}

export interface PlayerStandings {
  competitionName: string;
  rows: PlayerStandingRow[];
}

/**
 * Standings for competitions that include one of the player's active teams.
 * Only rows for those competitions are returned — a player never sees other
 * competitions their club runs.
 */
export async function getPlayerStandings(
  db: Db,
  clubId: string,
  userId: string,
): Promise<PlayerStandings[]> {
  const teamIds = await myActiveTeamIds(db, clubId, userId);
  if (teamIds.length === 0) return [];

  const entryRows = await db
    .select({
      competitionId: competitionEntries.competitionId,
      competitionName: competitions.name,
    })
    .from(competitionEntries)
    .innerJoin(competitions, eq(competitionEntries.competitionId, competitions.id))
    .where(
      and(
        eq(competitions.clubId, clubId),
        inArray(competitionEntries.teamId, teamIds),
      ),
    );
  const compIds = [...new Set(entryRows.map((r) => r.competitionId).filter(Boolean))];
  if (compIds.length === 0) return [];
  const nameById = new Map(
    entryRows.map((r) => [r.competitionId as string, r.competitionName]),
  );

  const standingRows = await db
    .select({
      competitionId: competitionStandings.competitionId,
      teamId: competitionStandings.teamId,
      teamName: teams.name,
      played: competitionStandings.played,
      won: competitionStandings.won,
      drawn: competitionStandings.drawn,
      lost: competitionStandings.lost,
      scoredFor: competitionStandings.scoredFor,
      scoredAgainst: competitionStandings.scoredAgainst,
      points: competitionStandings.points,
      position: competitionStandings.position,
    })
    .from(competitionStandings)
    .innerJoin(teams, eq(competitionStandings.teamId, teams.id))
    .where(
      and(
        eq(competitionStandings.clubId, clubId),
        inArray(competitionStandings.competitionId, compIds),
      ),
    )
    .orderBy(asc(competitionStandings.position), desc(competitionStandings.points));

  const byComp = new Map<string, PlayerStandingRow[]>();
  for (const r of standingRows) {
    const list = byComp.get(r.competitionId) ?? [];
    list.push({
      teamId: r.teamId,
      teamName: r.teamName,
      played: r.played,
      won: r.won,
      drawn: r.drawn,
      lost: r.lost,
      scoredFor: r.scoredFor,
      scoredAgainst: r.scoredAgainst,
      points: r.points,
      position: r.position,
      isMyTeam: teamIds.includes(r.teamId),
    });
    byComp.set(r.competitionId, list);
  }
  return [...byComp.entries()].map(([compId, rows]) => ({
    competitionName: nameById.get(compId) ?? "Competition",
    rows,
  }));
}
