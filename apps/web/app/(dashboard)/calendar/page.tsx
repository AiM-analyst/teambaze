import { ScheduleCreate } from "../../../components/operations/ScheduleCreate";
import { Alert, Badge, Card, EmptyState } from "@teambaze/ui";
import { asc, eq } from "drizzle-orm";
import { clubs, getDb, teams, trainingSessions, listClubFixtures } from "@teambaze/database";
import { getWorkspace } from "../../../lib/club-workspace";
import { formatDate } from "../../../lib/club-workspace-format";
import {
  CalendarClock,
  CalendarDays,
  Clock,
  Dumbbell,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

/**
 * Calendar & Training — implemented from the supplied Stitch design.
 *
 * The week grid is built from the club's real training sessions: each column
 * is a day of the current week and each chip is a session that actually
 * exists in this club. Nothing is invented — a day with no sessions is shown
 * as empty.
 */
export const dynamic = "force-dynamic";

const DAY_MS = 86_400_000;

function startOfWeek(now: Date): Date {
  const d = new Date(now);
  d.setUTCHours(0, 0, 0, 0);
  // Monday-first week.
  const day = (d.getUTCDay() + 6) % 7;
  return new Date(d.getTime() - day * DAY_MS);
}

function timeLabel(value: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone }).format(value);
}

export default async function CalendarPage({searchParams}: {searchParams: {week?: string; squad?: string}}) {
  const workspace = await getWorkspace();
  if (!workspace?.club) {
    return (
      <div className="tb-page">
        <Alert tone="warning" title="No active club">
          You need an active club membership.
        </Alert>
      </div>
    );
  }

  if (!workspace.permissions.includes("fixtures.view")) {
    return <div className="tb-page"><Alert tone="warning" title="Calendar access unavailable" /></div>;
  }

  const db = getDb();
  const [rows, teamRows, [club]] = await Promise.all([
    db
      .select()
      .from(trainingSessions)
      .where(eq(trainingSessions.clubId, workspace.club.id))
      .orderBy(asc(trainingSessions.startsAt)),
    db
      .select({ id: teams.id, name: teams.name })
      .from(teams)
      .where(eq(teams.clubId, workspace.club.id)),
    db.select({ timezone: clubs.timezone }).from(clubs).where(eq(clubs.id, workspace.club.id)).limit(1),
  ]);
  const matches = await listClubFixtures(db, workspace.club.id);
  const teamNames = new Map(teamRows.map((team) => [team.id, team.name]));

  const now = new Date();
  const zone = club?.timezone ?? "UTC";
  const key = (date: Date) => new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: zone }).format(date);
  const today = new Date(key(now) + "T00:00:00Z");
  const requested = /^\d{4}-\d{2}-\d{2}$/.test(searchParams.week ?? "") ? new Date(`${searchParams.week}T00:00:00Z`) : today;
  const weekStart = startOfWeek(Number.isFinite(requested.getTime()) ? requested : today);
  const selectedSquad = teamNames.has(searchParams.squad ?? "") ? searchParams.squad : undefined;
  function weekHref(offset: number) {
    const date = new Date(weekStart.getTime() + offset * 7 * DAY_MS).toISOString().slice(0, 10);
    const params = new URLSearchParams({ week: date });
    if (selectedSquad) params.set("squad", selectedSquad);
    return `/calendar?${params}`;
  }
  const weekEnd = new Date(weekStart.getTime() + 7 * DAY_MS);
  const days = Array.from({ length: 7 }, (_, i) => new Date(weekStart.getTime() + i * DAY_MS));

  const training = rows.filter((row) => !selectedSquad || row.teamId === selectedSquad).map((row) => ({
    id: row.id,
    title: row.title,
    startsAt: new Date(row.startsAt),
    endsAt: row.endsAt ? new Date(row.endsAt) : null,
    status: row.sessionStatus,
    teamName: row.teamId ? teamNames.get(row.teamId) ?? "Team" : "All squads",
  }));

  const sessions = [
    ...training.map((session) => ({ ...session, href: null as string | null })),
    ...matches.filter((match) => match.scheduledAt && (!selectedSquad || match.homeTeamId === selectedSquad || match.awayTeamId === selectedSquad)).map((match) => ({
      id: match.id, title: `${match.homeTeamName ?? "Home"} vs ${match.awayTeamName ?? "Away"}`,
      startsAt: new Date(match.scheduledAt!), endsAt: null, status: match.fixtureStatus,
      teamName: "Match", href: `/fixtures?match=${match.id}`,
    })),
  ].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());

  const firstDay = weekStart.toISOString().slice(0, 10);
  const lastDay = weekEnd.toISOString().slice(0, 10);
  const thisWeek = sessions.filter((s) => key(s.startsAt) >= firstDay && key(s.startsAt) < lastDay);
  const upcoming = sessions.filter((s) => s.startsAt >= now);
  const squadsInvolved = new Set(thisWeek.map((s) => s.teamName)).size;

  return (
    <div className="tb-page">
      <div className="tb-page__head">
        <div>
          <div className="tb-row" style={{ gap: "var(--d-space-sm)" }}>
            <h1>Calendar &amp; Training</h1>
          </div>
          <p>Plan club activities, coordinate training, and keep athletes and coaches in sync.</p>
        </div>
        <div className="tb-dash-toolbar">
          {workspace.permissions.includes("training.manage") && <ScheduleCreate clubId={workspace.club.id} kind="training" squads={teamRows} />}
          <a className="tb-dash-select" href={weekHref(-1)} aria-label="Previous week"><ChevronLeft size={18} /></a>
          <a className="tb-dash-select" href={selectedSquad ? `/calendar?squad=${selectedSquad}` : "/calendar"}>Today</a>
          <a className="tb-dash-select" href={weekHref(1)} aria-label="Next week"><ChevronRight size={18} /></a>
          <span className="tb-dash-select" aria-label="Week">
            <CalendarDays size={20} aria-hidden="true" />
            {formatDate(weekStart, { day: "numeric", month: "short", timeZone: "UTC" })} –{" "}
            {formatDate(new Date(weekEnd.getTime() - DAY_MS), { day: "numeric", month: "short", timeZone: "UTC" })}
          </span>
        </div>
      </div>

      <section className="tb-kpis" aria-label="Calendar totals">
        <div className="tb-stat">
          <div className="tb-row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
            <div>
              <span className="tb-stat__label">Scheduled Events</span>
              <div className="tb-stat__value">{sessions.length}</div>
            </div>
            <span className="tb-dash-kpiicon" aria-hidden="true">
              <CalendarDays size={20} />
            </span>
          </div>
          <p className="tb-stat__sub">{thisWeek.length} in the selected week</p>
        </div>
        <div className="tb-stat">
          <div className="tb-row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
            <div>
              <span className="tb-stat__label">Upcoming</span>
              <div className="tb-stat__value">{upcoming.length}</div>
            </div>
            <span className="tb-dash-kpiicon" aria-hidden="true">
              <CalendarClock size={20} />
            </span>
          </div>
          <p className="tb-stat__sub">Sessions still to run</p>
        </div>
        <div className="tb-stat">
          <div className="tb-row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
            <div>
              <span className="tb-stat__label">Squads Active</span>
              <div className="tb-stat__value">{squadsInvolved}</div>
            </div>
            <span className="tb-dash-kpiicon" aria-hidden="true">
              <Dumbbell size={20} />
            </span>
          </div>
          <p className="tb-stat__sub">Squads with sessions in this week</p>
        </div>
      </section>

      <Card>
        <div className="tb-cardhead">
          <div>
            <h2>Club week</h2>
            <p className="tb-dash-caption">Matches and training for {workspace.club.name}</p>
          </div>
          <Badge tone="slate">{thisWeek.length} sessions</Badge>
        </div>

        <form className="tb-operations-filter" action="/calendar">
          <input type="hidden" name="week" value={weekStart.toISOString().slice(0, 10)} />
          <label htmlFor="calendar-squad">Squad</label>
          <select className="tb-input" id="calendar-squad" name="squad" defaultValue={selectedSquad ?? ""}>
            <option value="">All squads</option>
            {teamRows.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}
          </select>
          <button className="tb-dash-select" type="submit">Apply filter</button>
        </form>
        <div className="tb-cal-grid">
          {days.map((day) => {
            const dayKey = day.toISOString().slice(0, 10);
            const daySessions = thisWeek.filter((s) => key(s.startsAt) === dayKey);
            const isToday = dayKey === key(now);
            return (
              <div
                className={isToday ? "tb-cal-day tb-cal-day--today" : "tb-cal-day"}
                key={day.toISOString()}
              >
                <div className="tb-cal-day__head">
                  <span className="tb-cal-day__dow">
                    {day.toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" })}
                  </span>
                  <span className="tb-cal-day__num">{day.getUTCDate()}</span>
                </div>
                <div className="tb-cal-day__body">
                  {daySessions.length === 0 ? (
                    <span className="tb-cal-day__empty">—</span>
                  ) : (
                    daySessions.map((s) => (
                      <div className="tb-cal-chip" key={s.id}>
                        <span className="tb-cal-chip__time">{timeLabel(s.startsAt, zone)}</span>
                        <span className="tb-cal-chip__title">{s.href ? <a href={s.href}>{s.title}</a> : s.title}</span>
                        <span className="tb-cal-chip__team">{s.teamName}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      <Card>
        <div className="tb-cardhead">
          <div>
            <h2>Club schedule</h2>
            <p className="tb-dash-caption">Matches and training in date order</p>
          </div>
          <Badge tone="slate">{sessions.length} recorded</Badge>
        </div>
        {sessions.length === 0 ? (
          <EmptyState
            title="No training sessions recorded"
            description="Sessions saved for this club will appear here."
          />
        ) : (
          <ul className="tb-list">
            {sessions.map((session) => (
              <li key={session.id} className="tb-dash-row">
                <div className="tb-dash-row__main">
                  <div className="tb-dash-datepill" aria-hidden="true">
                    <span className="tb-dash-datepill__dow">
                      {session.startsAt.toLocaleDateString("en-GB", { weekday: "short", timeZone: zone })}
                    </span>
                    <span className="tb-dash-datepill__day">{Number(key(session.startsAt).slice(-2))}</span>
                    <span className="tb-dash-datepill__mon">
                      {session.startsAt.toLocaleDateString("en-GB", { month: "short", timeZone: zone })}
                    </span>
                  </div>
                  <div className="tb-dash-row__body">
                    <div className="tb-dash-row__meta">
                      <span>{timeLabel(session.startsAt, zone)}</span>
                      <span>•</span>
                      <span>{session.teamName}</span>
                    </div>
                    <p className="tb-dash-row__title">{session.href ? <a href={session.href}>{session.title}</a> : session.title}</p>
                    <p className="tb-dash-row__sub">
                      <Clock size={16} aria-hidden="true" />
                      {formatDate(session.startsAt, { timeZone: zone })}
                      {session.endsAt ? ` · ends ${timeLabel(session.endsAt, zone)}` : ""}
                    </p>
                  </div>
                </div>
                <div className="tb-dash-row__side">
                  <Badge tone={session.status === "scheduled" ? "mint" : "slate"}>
                    {session.status}
                  </Badge>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
