/**
 * Coach workspace data layer.
 *
 * SCOPE RULE (binding): a coach only ever sees the squads the Club Admin
 * assigned them. Assignment lives in `team_memberships` with
 * `membership_type = 'coach'`, active, and never left. Every function below
 * takes BOTH `clubId` and `userId` and filters on both, so a crafted clubId
 * or teamId in a request can never widen what a coach can read.
 *
 * The Club Admin is the only writer of coach assignments — nothing here
 * creates or removes an assignment.
 */
import { and, asc, desc, eq, gte, inArray, isNull, or, sql } from "drizzle-orm";
import {
  attendanceRecords,
  fixtures,
  playerProfiles,
  seasons,
  teamMemberships,
  teams,
  trainingSessions,
  users,
  venues,
} from "./schema/index.js";
import type { Db } from "./client.js";

/** The membership type that marks a coaching assignment on a squad. */
export const COACH_MEMBERSHIP_TYPE = "coach";

export interface CoachSquad {
  teamId: string;
  name: string;
  slug: string;
  ageGroup: string | null;
  teamStatus: string;
  playerCount: number;
  coachCount: number;
}

/** Squads this user coaches inside one club. Empty when nothing is assigned. */
export async function listCoachSquads(
  db: Db,
  clubId: string,
  userId: string,
): Promise<CoachSquad[]> {
  const squadRows = await db
    .select({
      teamId: teams.id,
      name: teams.name,
      slug: teams.slug,
      ageGroup: teams.ageGroup,
      teamStatus: teams.status,
    })
    .from(teamMemberships)
    .innerJoin(teams, eq(teams.id, teamMemberships.teamId))
    .where(
      and(
        eq(teamMemberships.clubId, clubId),
        eq(teamMemberships.userId, userId),
        inArray(teamMemberships.membershipType, [COACH_MEMBERSHIP_TYPE, "manager", "team_manager"]),
        eq(teamMemberships.status, "active"),
        isNull(teamMemberships.leftAt),
      ),
    )
    .orderBy(asc(teams.name));

  if (!squadRows.length) return [];

  const squadIds = squadRows.map((row) => row.teamId);

  // One grouped query for roster counts — never N+1 per squad.
  const counts = await db
    .select({
      teamId: teamMemberships.teamId,
      membershipType: teamMemberships.membershipType,
      total: sql<number>`count(*)::int`,
    })
    .from(teamMemberships)
    .where(
      and(
        eq(teamMemberships.clubId, clubId),
        inArray(teamMemberships.teamId, squadIds),
        eq(teamMemberships.status, "active"),
        isNull(teamMemberships.leftAt),
      ),
    )
    .groupBy(teamMemberships.teamId, teamMemberships.membershipType);

  const players = new Map<string, number>();
  const coaches = new Map<string, number>();
  for (const row of counts) {
    if (row.membershipType === "player") {
      players.set(row.teamId, (players.get(row.teamId) ?? 0) + row.total);
    } else if (row.membershipType === COACH_MEMBERSHIP_TYPE) {
      coaches.set(row.teamId, (coaches.get(row.teamId) ?? 0) + row.total);
    }
  }

  return squadRows.map((row) => ({
    ...row,
    playerCount: players.get(row.teamId) ?? 0,
    coachCount: coaches.get(row.teamId) ?? 0,
  }));
}

/**
 * Authorization gate for a single squad. Returns false unless the user is an
 * active coach ON THAT TEAM IN THAT CLUB — so /coach/squads/<id> cannot be
 * reached by guessing ids from another club or another squad.
 */
export async function isCoachOfSquad(
  db: Db,
  clubId: string,
  userId: string,
  teamId: string,
): Promise<boolean> {
  const [row] = await db
    .select({ id: teamMemberships.id })
    .from(teamMemberships)
    .where(
      and(
        eq(teamMemberships.clubId, clubId),
        eq(teamMemberships.userId, userId),
        eq(teamMemberships.teamId, teamId),
        inArray(teamMemberships.membershipType, [COACH_MEMBERSHIP_TYPE, "manager", "team_manager"]),
        eq(teamMemberships.status, "active"),
        isNull(teamMemberships.leftAt),
      ),
    )
    .limit(1);
  return Boolean(row);
}

export interface CoachFixture {
  id: string;
  homeTeamId: string | null;
  awayTeamId: string | null;
  homeTeamName: string | null;
  awayTeamName: string | null;
  /** The assigned squad in this fixture, and whether it is home or away. */
  squadId: string | null;
  squadName: string | null;
  venueName: string | null;
  seasonName: string | null;
  scheduledAt: Date | null;
  fixtureStatus: string;
  homeScore: string | null;
  awayScore: string | null;
  resultSummary: string | null;
}

const UPCOMING_FIXTURE_STATUS = ["scheduled", "rescheduled"];

/** Fixtures involving any of the user's squads. `upcoming` filters by date. */
export async function listCoachFixtures(
  db: Db,
  clubId: string,
  userId: string,
  opts: { upcoming?: boolean; limit?: number; now?: Date } = {},
): Promise<CoachFixture[]> {
  const squadIds = (await listCoachSquads(db, clubId, userId)).map((s) => s.teamId);
  if (!squadIds.length) return [];

  const now = opts.now ?? new Date();

  // A squad plays either side of a fixture: match on home OR away.
  const teamScope = or(
    inArray(fixtures.homeTeamId, squadIds),
    inArray(fixtures.awayTeamId, squadIds),
  );

  const rows = await db
    .select({
      id: fixtures.id,
      homeTeamId: fixtures.homeTeamId,
      awayTeamId: fixtures.awayTeamId,
      opponentName: fixtures.opponentName,
      scheduledAt: fixtures.scheduledAt,
      fixtureStatus: fixtures.fixtureStatus,
      homeScore: fixtures.homeScore,
      awayScore: fixtures.awayScore,
      resultSummary: fixtures.resultSummary,
      venueName: venues.name,
      seasonName: seasons.name,
    })
    .from(fixtures)
    .leftJoin(venues, eq(venues.id, fixtures.venueId))
    .leftJoin(seasons, eq(seasons.id, fixtures.seasonId))
    .where(
      and(
        eq(fixtures.clubId, clubId),
        teamScope,
        ...(opts.upcoming
          ? [gte(fixtures.scheduledAt, now), sql`${fixtures.fixtureStatus} in ${UPCOMING_FIXTURE_STATUS}`]
          : []),
      ),
    )
    .orderBy(
      opts.upcoming ? asc(fixtures.scheduledAt) : desc(fixtures.scheduledAt),
    )
    .limit(opts.limit ?? 20);

  if (!rows.length) return [];

  const teamIds = [
    ...new Set(
      rows.flatMap((row) => [row.homeTeamId, row.awayTeamId]).filter((id): id is string => Boolean(id)),
    ),
  ];
  const teamRows = await db
    .select({ id: teams.id, name: teams.name })
    .from(teams)
    .where(and(eq(teams.clubId, clubId), inArray(teams.id, teamIds)));
  const names = new Map(teamRows.map((team) => [team.id, team.name]));

  return rows.map((row) => {
    const squadId =
      [row.homeTeamId, row.awayTeamId].find((id) => id && squadIds.includes(id)) ?? null;
    return {
      ...row,
      fixtureStatus: row.fixtureStatus as string,
      homeTeamName: row.homeTeamId ? names.get(row.homeTeamId) ?? null : row.opponentName,
      awayTeamName: row.awayTeamId ? names.get(row.awayTeamId) ?? null : row.opponentName,
      squadId,
      squadName: squadId ? names.get(squadId) ?? null : null,
    };
  });
}

export interface CoachTrainingSession {
  id: string;
  teamId: string | null;
  teamName: string | null;
  title: string;
  description: string | null;
  startsAt: Date;
  endsAt: Date | null;
  sessionStatus: string;
  venueName: string | null;
  confirmed: number;
  squadPlayerCount: number;
}

/** Training sessions for the user's squads. `upcoming` filters by date. */
export async function listCoachTraining(
  db: Db,
  clubId: string,
  userId: string,
  opts: { upcoming?: boolean; limit?: number; now?: Date } = {},
): Promise<CoachTrainingSession[]> {
  const squads = await listCoachSquads(db, clubId, userId);
  const squadIds = squads.map((s) => s.teamId);
  if (!squadIds.length) return [];

  const now = opts.now ?? new Date();
  const rows = await db
    .select({
      id: trainingSessions.id,
      teamId: trainingSessions.teamId,
      title: trainingSessions.title,
      description: trainingSessions.description,
      startsAt: trainingSessions.startsAt,
      endsAt: trainingSessions.endsAt,
      sessionStatus: trainingSessions.sessionStatus,
      venueName: venues.name,
    })
    .from(trainingSessions)
    .leftJoin(venues, eq(venues.id, trainingSessions.venueId))
    .where(
      and(
        eq(trainingSessions.clubId, clubId),
        inArray(trainingSessions.teamId, squadIds),
        ...(opts.upcoming ? [gte(trainingSessions.startsAt, now)] : []),
      ),
    )
    .orderBy(opts.upcoming ? asc(trainingSessions.startsAt) : desc(trainingSessions.startsAt))
    .limit(opts.limit ?? 10);

  if (!rows.length) return [];

  const sessionIds = rows.map((row) => row.id);
  const marked = await db
    .select({
      sessionId: attendanceRecords.sessionId,
      status: attendanceRecords.attendanceStatus,
      total: sql<number>`count(*)::int`,
    })
    .from(attendanceRecords)
    .where(
      and(
        eq(attendanceRecords.clubId, clubId),
        inArray(attendanceRecords.sessionId, sessionIds),
      ),
    )
    .groupBy(attendanceRecords.sessionId, attendanceRecords.attendanceStatus);

  const bySession = new Map<string, { present: number; total: number }>();
  for (const row of marked) {
    const entry = bySession.get(row.sessionId) ?? { present: 0, total: 0 };
    entry.total += row.total;
    if (row.status === "present" || row.status === "late") entry.present += row.total;
    bySession.set(row.sessionId, entry);
  }

  const names = new Map(squads.map((s) => [s.teamId, s]));

  return rows.map((row) => {
    const squad = row.teamId ? names.get(row.teamId) : undefined;
    const marked = row.teamId ? bySession.get(row.id) : undefined;
    return {
      ...row,
      sessionStatus: row.sessionStatus as string,
      teamName: row.teamId ? squad?.name ?? null : null,
      confirmed: marked?.present ?? 0,
      squadPlayerCount: squad?.playerCount ?? 0,
    };
  });
}

export interface AttendanceRoll {
  sessionId: string;
  teamId: string | null;
  teamName: string | null;
  title: string;
  startsAt: Date;
  present: number;
  late: number;
  absent: number;
  excused: number;
  total: number;
  /** present + late as a percentage of everyone marked, or null if none marked. */
  attendanceRate: number | null;
}

/**
 * Recent attendance for the user's squads, newest first. Sessions with no
 * marks are reported with `total: 0` and a null rate — never as 0%.
 */
export async function listCoachAttendance(
  db: Db,
  clubId: string,
  userId: string,
  limit = 5,
): Promise<AttendanceRoll[]> {
  const squads = await listCoachSquads(db, clubId, userId);
  const squadIds = squads.map((s) => s.teamId);
  if (!squadIds.length) return [];

  const sessions = await db
    .select({
      id: trainingSessions.id,
      teamId: trainingSessions.teamId,
      title: trainingSessions.title,
      startsAt: trainingSessions.startsAt,
      sessionStatus: trainingSessions.sessionStatus,
    })
    .from(trainingSessions)
    .where(
      and(
        eq(trainingSessions.clubId, clubId),
        inArray(trainingSessions.teamId, squadIds),
        eq(trainingSessions.sessionStatus, "completed"),
      ),
    )
    .orderBy(desc(trainingSessions.startsAt))
    .limit(limit);

  if (!sessions.length) return [];

  const sessionIds = sessions.map((s) => s.id);
  const marked = await db
    .select({
      sessionId: attendanceRecords.sessionId,
      status: attendanceRecords.attendanceStatus,
      total: sql<number>`count(*)::int`,
    })
    .from(attendanceRecords)
    .where(
      and(
        eq(attendanceRecords.clubId, clubId),
        inArray(attendanceRecords.sessionId, sessionIds),
      ),
    )
    .groupBy(attendanceRecords.sessionId, attendanceRecords.attendanceStatus);

  const bySession = new Map<string, AttendanceRoll>();
  const names = new Map(squads.map((s) => [s.teamId, s]));

  for (const session of sessions) {
    const squad = session.teamId ? names.get(session.teamId) : undefined;
    bySession.set(session.id, {
      sessionId: session.id,
      teamId: session.teamId,
      teamName: session.teamId ? squad?.name ?? null : null,
      title: session.title,
      startsAt: session.startsAt,
      present: 0,
      late: 0,
      absent: 0,
      excused: 0,
      total: 0,
      attendanceRate: null,
    });
  }

  for (const row of marked) {
    const roll = bySession.get(row.sessionId);
    if (!roll) continue;
    if (row.status === "present") roll.present += row.total;
    else if (row.status === "late") roll.late += row.total;
    else if (row.status === "absent") roll.absent += row.total;
    else if (row.status === "excused") roll.excused += row.total;
    roll.total += row.total;
  }

  for (const roll of bySession.values()) {
    roll.attendanceRate = roll.total
      ? Math.round(((roll.present + roll.late) / roll.total) * 1000) / 10
      : null;
  }

  return sessions.map((s) => bySession.get(s.id)!);
}

export interface CoachSquadRoster {
  teamMembershipId: string;
  userId: string;
  name: string;
  email: string;
  membershipType: string;
  jerseyNumber: number | null;
  joinedAt: Date;
}

/**
 * Roster for one squad — only reachable after `isCoachOfSquad()` returns
 * true. Medical and safeguarding detail is deliberately absent here.
 */
export async function getCoachSquadRoster(
  db: Db,
  clubId: string,
  userId: string,
  teamId: string,
): Promise<CoachSquadRoster[] | null> {
  if (!(await isCoachOfSquad(db, clubId, userId, teamId))) return null;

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
        isNull(teamMemberships.leftAt),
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

export interface CoachDashboardSummary {
  squads: CoachSquad[];
  squadCount: number;
  athleteCount: number;
  upcomingFixtures: CoachFixture[];
  nextFixture: CoachFixture | null;
  recentResults: CoachFixture[];
  upcomingTraining: CoachTrainingSession[];
  attendance: AttendanceRoll[];
}

/**
 * Everything the Coach Dashboard renders, in one server call.
 *
 * Figures are computed from real rows only. Where a design element has no
 * backing data (fitness status, league rank, weather) this returns nothing
 * for it rather than a number, so the UI can show an honest empty state.
 */
export async function getCoachDashboard(
  db: Db,
  clubId: string,
  userId: string,
): Promise<CoachDashboardSummary> {
  const [squads, upcomingFixtures, recentResults, upcomingTraining, attendance] =
    await Promise.all([
      listCoachSquads(db, clubId, userId),
      listCoachFixtures(db, clubId, userId, { upcoming: true, limit: 5 }),
      listCoachResults(db, clubId, userId, 5),
      listCoachTraining(db, clubId, userId, { upcoming: true, limit: 3 }),
      listCoachAttendance(db, clubId, userId, 3),
    ]);

  return {
    squads,
    squadCount: squads.length,
    athleteCount: squads.reduce((sum, squad) => sum + squad.playerCount, 0),
    upcomingFixtures,
    nextFixture: upcomingFixtures[0] ?? null,
    recentResults,
    upcomingTraining,
    attendance,
  };
}

/** Completed fixtures for the user's squads, newest first. */
export async function listCoachResults(
  db: Db,
  clubId: string,
  userId: string,
  limit = 5,
): Promise<CoachFixture[]> {
  const squads = await listCoachSquads(db, clubId, userId);
  const squadIds = squads.map((s) => s.teamId);
  if (!squadIds.length) return [];

  const rows = await db
    .select({
      id: fixtures.id,
      homeTeamId: fixtures.homeTeamId,
      awayTeamId: fixtures.awayTeamId,
      opponentName: fixtures.opponentName,
      scheduledAt: fixtures.scheduledAt,
      fixtureStatus: fixtures.fixtureStatus,
      homeScore: fixtures.homeScore,
      awayScore: fixtures.awayScore,
      resultSummary: fixtures.resultSummary,
      venueName: venues.name,
      seasonName: seasons.name,
    })
    .from(fixtures)
    .leftJoin(venues, eq(venues.id, fixtures.venueId))
    .leftJoin(seasons, eq(seasons.id, fixtures.seasonId))
    .where(
      and(
        eq(fixtures.clubId, clubId),
        or(
          inArray(fixtures.homeTeamId, squadIds),
          inArray(fixtures.awayTeamId, squadIds),
        ),
        eq(fixtures.fixtureStatus, "completed"),
      ),
    )
    .orderBy(desc(fixtures.scheduledAt))
    .limit(limit);

  if (!rows.length) return [];

  const teamIds = [
    ...new Set(
      rows.flatMap((row) => [row.homeTeamId, row.awayTeamId]).filter((id): id is string => Boolean(id)),
    ),
  ];
  const teamRows = await db
    .select({ id: teams.id, name: teams.name })
    .from(teams)
    .where(and(eq(teams.clubId, clubId), inArray(teams.id, teamIds)));
  const names = new Map(teamRows.map((team) => [team.id, team.name]));

  return rows.map((row) => {
    const squadId =
      [row.homeTeamId, row.awayTeamId].find((id) => id && squadIds.includes(id)) ?? null;
    return {
      ...row,
      fixtureStatus: row.fixtureStatus as string,
      homeTeamName: row.homeTeamId ? names.get(row.homeTeamId) ?? null : row.opponentName,
      awayTeamName: row.awayTeamId ? names.get(row.awayTeamId) ?? null : row.opponentName,
      squadId,
      squadName: squadId ? names.get(squadId) ?? null : null,
    };
  });
}
export interface CoachPlayerDetail {
  userId: string;
  name: string;
  email: string;
  jerseyNumber: number | null;
  joinedAt: Date;
  dateOfBirth: string | null;
  playerNumber: string | null;
  dominantHand: string | null;
  playingPosition: string | null;
}

export interface CoachFixtureDetail {
  id: string;
  homeTeamId: string | null;
  awayTeamId: string | null;
  homeTeamName: string | null;
  awayTeamName: string | null;
  squadId: string | null;
  squadName: string | null;
  venueName: string | null;
  venueAddress: string | null;
  venueCapacity: number | null;
  seasonName: string | null;
  scheduledAt: Date | null;
  completedAt: Date | null;
  fixtureStatus: string;
  homeScore: string | null;
  awayScore: string | null;
  resultSummary: string | null;
}

/**
 * One fixture by id, for the Fixture Details screen. Returns null unless the
 * fixture belongs to the club AND involves at least one squad the user
 * coaches there — same scoping rule as every other function in this module.
 */
export async function getCoachFixture(
  db: Db,
  clubId: string,
  userId: string,
  fixtureId: string,
): Promise<CoachFixtureDetail | null> {
  const squadIds = (await listCoachSquads(db, clubId, userId)).map((s) => s.teamId);
  if (!squadIds.length) return null;

  const [row] = await db
    .select({
      id: fixtures.id,
      homeTeamId: fixtures.homeTeamId,
      awayTeamId: fixtures.awayTeamId,
      opponentName: fixtures.opponentName,
      scheduledAt: fixtures.scheduledAt,
      completedAt: fixtures.completedAt,
      fixtureStatus: fixtures.fixtureStatus,
      homeScore: fixtures.homeScore,
      awayScore: fixtures.awayScore,
      resultSummary: fixtures.resultSummary,
      venueName: venues.name,
      venueAddress: venues.address,
      venueCapacity: venues.capacity,
      seasonName: seasons.name,
    })
    .from(fixtures)
    .leftJoin(venues, eq(venues.id, fixtures.venueId))
    .leftJoin(seasons, eq(seasons.id, fixtures.seasonId))
    .where(
      and(
        eq(fixtures.id, fixtureId),
        eq(fixtures.clubId, clubId),
        or(
          inArray(fixtures.homeTeamId, squadIds),
          inArray(fixtures.awayTeamId, squadIds),
        ),
      ),
    )
    .limit(1);

  if (!row) return null;

  const teamIds = [row.homeTeamId, row.awayTeamId].filter((id): id is string => Boolean(id));
  const teamRows = teamIds.length
    ? await db
        .select({ id: teams.id, name: teams.name })
        .from(teams)
        .where(and(eq(teams.clubId, clubId), inArray(teams.id, teamIds)))
    : [];
  const names = new Map(teamRows.map((team) => [team.id, team.name]));

  const squadId =
    [row.homeTeamId, row.awayTeamId].find((id) => id && squadIds.includes(id)) ?? null;

  return {
    id: row.id,
    homeTeamId: row.homeTeamId,
    awayTeamId: row.awayTeamId,
    homeTeamName: row.homeTeamId ? names.get(row.homeTeamId) ?? null : row.opponentName,
    awayTeamName: row.awayTeamId ? names.get(row.awayTeamId) ?? null : row.opponentName,
    squadId,
    squadName: squadId ? names.get(squadId) ?? null : null,
    venueName: row.venueName,
    venueAddress: row.venueAddress,
    venueCapacity: row.venueCapacity,
    seasonName: row.seasonName,
    scheduledAt: row.scheduledAt,
    completedAt: row.completedAt,
    fixtureStatus: row.fixtureStatus,
    homeScore: row.homeScore,
    awayScore: row.awayScore,
    resultSummary: row.resultSummary,
  };
}

/**
 * One roster member's profile for the Player Profile screen. Returns null
 * unless the user is an active coach on the team holding this membership —
 * so a player or coach from another squad cannot read across teams.
 */
export async function getCoachPlayerDetail(
  db: Db,
  clubId: string,
  userId: string,
  teamId: string,
  playerUserId: string,
): Promise<CoachPlayerDetail | null> {
  if (!(await isCoachOfSquad(db, clubId, userId, teamId))) return null;

  const [row] = await db
    .select({
      userId: users.id,
      firstName: users.firstName,
      lastName: users.lastName,
      displayName: users.displayName,
      email: users.email,
      jerseyNumber: teamMemberships.jerseyNumber,
      joinedAt: teamMemberships.joinedAt,
      dateOfBirth: playerProfiles.dateOfBirth,
      playerNumber: playerProfiles.playerNumber,
      dominantHand: playerProfiles.dominantHand,
      playingPosition: playerProfiles.playingPosition,
    })
    .from(teamMemberships)
    .innerJoin(users, eq(users.id, teamMemberships.userId))
    .leftJoin(
      playerProfiles,
      and(
        eq(playerProfiles.userId, users.id),
        eq(playerProfiles.clubId, clubId),
      ),
    )
    .where(
      and(
        eq(teamMemberships.clubId, clubId),
        eq(teamMemberships.teamId, teamId),
        eq(teamMemberships.userId, playerUserId),
        eq(teamMemberships.membershipType, "player"),
        eq(teamMemberships.status, "active"),
        isNull(teamMemberships.leftAt),
      ),
    )
    .limit(1);

  if (!row) return null;

  return {
    userId: row.userId,
    name:
      row.displayName?.trim() ||
      [row.firstName, row.lastName].filter(Boolean).join(" ").trim() ||
      row.email,
    email: row.email,
    jerseyNumber: row.jerseyNumber,
    joinedAt: row.joinedAt,
    dateOfBirth: row.dateOfBirth ?? null,
    playerNumber: row.playerNumber,
    dominantHand: row.dominantHand,
    playingPosition: row.playingPosition,
  };
}

export interface CoachSessionRollRow {
  userId: string;
  name: string;
  jerseyNumber: number | null;
  status: "present" | "late" | "absent" | "excused" | null;
  notes: string | null;
  markedAt: Date | null;
}

export interface CoachSessionRoll {
  sessionId: string;
  teamId: string;
  teamName: string;
  title: string;
  description: string | null;
  startsAt: Date;
  venueName: string | null;
  sessionStatus: string;
  roster: CoachSessionRollRow[];
}

/**
 * The full roll-call for ONE training session on ONE assigned squad: every
 * active player member with their current mark (null when unmarked). Gated by
 * isCoachOfSquad() — a session id from another club or squad returns null.
 */
export async function getCoachSessionRoll(
  db: Db,
  clubId: string,
  userId: string,
  sessionId: string,
): Promise<CoachSessionRoll | null> {
  const [session] = await db
    .select({
      id: trainingSessions.id,
      teamId: trainingSessions.teamId,
      title: trainingSessions.title,
      description: trainingSessions.description,
      startsAt: trainingSessions.startsAt,
      sessionStatus: trainingSessions.sessionStatus,
      venueName: venues.name,
    })
    .from(trainingSessions)
    .leftJoin(venues, eq(venues.id, trainingSessions.venueId))
    .where(and(eq(trainingSessions.id, sessionId), eq(trainingSessions.clubId, clubId)))
    .limit(1);

  if (!session?.teamId) return null;
  if (!(await isCoachOfSquad(db, clubId, userId, session.teamId))) return null;

  const squad = (await listCoachSquads(db, clubId, userId)).find(
    (s) => s.teamId === session.teamId,
  );

  const members = await db
    .select({
      userId: teamMemberships.userId,
      firstName: users.firstName,
      lastName: users.lastName,
      displayName: users.displayName,
      email: users.email,
      jerseyNumber: teamMemberships.jerseyNumber,
    })
    .from(teamMemberships)
    .innerJoin(users, eq(users.id, teamMemberships.userId))
    .where(
      and(
        eq(teamMemberships.clubId, clubId),
        eq(teamMemberships.teamId, session.teamId),
        eq(teamMemberships.membershipType, "player"),
        eq(teamMemberships.status, "active"),
        isNull(teamMemberships.leftAt),
      ),
    )
    .orderBy(asc(teamMemberships.jerseyNumber), asc(users.lastName));

  const marks = await db
    .select({
      userId: attendanceRecords.userId,
      status: attendanceRecords.attendanceStatus,
      notes: attendanceRecords.notes,
      markedAt: attendanceRecords.markedAt,
    })
    .from(attendanceRecords)
    .where(
      and(
        eq(attendanceRecords.clubId, clubId),
        eq(attendanceRecords.sessionId, sessionId),
      ),
    );
  const markByUser = new Map(marks.map((m) => [m.userId, m]));

  return {
    sessionId: session.id,
    teamId: session.teamId,
    teamName: squad?.name ?? "Squad",
    title: session.title,
    description: session.description,
    startsAt: session.startsAt,
    venueName: session.venueName,
    sessionStatus: session.sessionStatus,
    roster: members.map((m) => {
      const mark = markByUser.get(m.userId);
      return {
        userId: m.userId,
        name:
          m.displayName?.trim() ||
          [m.firstName, m.lastName].filter(Boolean).join(" ").trim() ||
          m.email,
        jerseyNumber: m.jerseyNumber,
        status: mark?.status ?? null,
        notes: mark?.notes ?? null,
        markedAt: mark?.markedAt ?? null,
      };
    }),
  };
}

export interface CoachPerPlayerAttendance {
  userId: string;
  name: string;
  marked: number;
  present: number;
  late: number;
  absent: number;
  excused: number;
  unexcusedRate: number | null;
}

export interface CoachReportsSummary {
  squads: CoachSquad[];
  playedFixtures: number;
  wins: number;
  draws: number;
  losses: number;
  /** present + late as a percentage of everyone marked, or null. */
  attendanceRate: number | null;
  sessionsMarked: number;
  players: CoachPerPlayerAttendance[];
  recentResults: CoachFixture[];
}

/**
 * Team Reports aggregates: win/loss record across completed fixtures of the
 * user's squads plus per-player attendance from real marks. Nothing here
 * invents batting/bowling figures — those have no schema yet.
 */
export async function getCoachReports(
  db: Db,
  clubId: string,
  userId: string,
): Promise<CoachReportsSummary> {
  const squads = await listCoachSquads(db, clubId, userId);
  const squadIds = squads.map((s) => s.teamId);
  const [recentResults, attendance] = await Promise.all([
    listCoachResults(db, clubId, userId, 100),
    (async (): Promise<
      { sessionId: string; status: string; total: number }[]
    > => {
      if (!squadIds.length) return [];
      return db
        .select({
          sessionId: attendanceRecords.sessionId,
          status: attendanceRecords.attendanceStatus,
          total: sql<number>`count(*)::int`,
        })
        .from(attendanceRecords)
        .innerJoin(
          trainingSessions,
          eq(trainingSessions.id, attendanceRecords.sessionId),
        )
        .where(
          and(
            eq(attendanceRecords.clubId, clubId),
            eq(trainingSessions.sessionStatus, "completed"),
            inArray(trainingSessions.teamId, squadIds),
          ),
        )
        .groupBy(attendanceRecords.sessionId, attendanceRecords.attendanceStatus);
    })(),
  ]);

  let wins = 0;
  let draws = 0;
  let losses = 0;
  for (const f of recentResults) {
    if (f.homeScore == null || f.awayScore == null) continue;
    const home = Number(f.homeScore);
    const away = Number(f.awayScore);
    if (!Number.isFinite(home) || !Number.isFinite(away)) continue;
    const mine = f.squadId === f.homeTeamId ? home : away;
    const theirs = f.squadId === f.homeTeamId ? away : home;
    if (mine > theirs) wins += 1;
    else if (mine < theirs) losses += 1;
    else draws += 1;
  }

  // Per-player tallies from marks, restricted to sessions of assigned squads.
  const players: CoachPerPlayerAttendance[] = [];
  if (squadIds.length) {
    const rosterRows = await db
      .select({
        userId: teamMemberships.userId,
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
          inArray(teamMemberships.teamId, squadIds),
          eq(teamMemberships.membershipType, "player"),
          eq(teamMemberships.status, "active"),
          isNull(teamMemberships.leftAt),
        ),
      );
    const tallies = new Map<string, CoachPerPlayerAttendance>();
    for (const row of rosterRows) {
      tallies.set(row.userId, {
        userId: row.userId,
        name:
          row.displayName?.trim() ||
          [row.firstName, row.lastName].filter(Boolean).join(" ").trim() ||
          row.email,
        marked: 0,
        present: 0,
        late: 0,
        absent: 0,
        excused: 0,
        unexcusedRate: null,
      });
    }

    const perUser = await db
      .select({
        userId: attendanceRecords.userId,
        status: attendanceRecords.attendanceStatus,
        total: sql<number>`count(*)::int`,
      })
      .from(attendanceRecords)
      .innerJoin(
        trainingSessions,
        eq(trainingSessions.id, attendanceRecords.sessionId),
      )
      .where(
        and(
          eq(attendanceRecords.clubId, clubId),
          eq(trainingSessions.sessionStatus, "completed"),
          inArray(trainingSessions.teamId, squadIds),
        ),
      )
      .groupBy(attendanceRecords.userId, attendanceRecords.attendanceStatus);

    for (const row of perUser) {
      const tally = tallies.get(row.userId);
      if (!tally) continue;
      if (row.status === "present") tally.present += row.total;
      else if (row.status === "late") tally.late += row.total;
      else if (row.status === "absent") tally.absent += row.total;
      else if (row.status === "excused") tally.excused += row.total;
      tally.marked += row.total;
    }

    for (const tally of tallies.values()) {
      const missed = tally.absent;
      tally.unexcusedRate = tally.marked
        ? Math.round((missed / tally.marked) * 1000) / 10
        : null;
    }
    players.push(...tallies.values());
  }

  // Aggregate rate across all marks on completed sessions of assigned squads.
  let presentLate = 0;
  let allMarked = 0;
  const sessionIds = new Set<string>();
  for (const row of attendance) {
    sessionIds.add(row.sessionId);
    if (row.status === "present" || row.status === "late") presentLate += row.total;
    allMarked += row.total;
  }

  return {
    squads,
    playedFixtures: recentResults.length,
    wins,
    draws,
    losses,
    attendanceRate: allMarked
      ? Math.round((presentLate / allMarked) * 1000) / 10
      : null,
    sessionsMarked: sessionIds.size,
    players,
    recentResults,
  };
}
