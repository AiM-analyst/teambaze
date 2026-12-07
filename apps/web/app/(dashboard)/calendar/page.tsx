import { Alert, Badge, Card, EmptyState } from "@teambaze/ui";
import { asc, eq } from "drizzle-orm";
import { getDb, teams, trainingSessions } from "@teambaze/database";
import { getWorkspace } from "../../../lib/club-workspace";
import { formatDate } from "../../../lib/club-workspace-format";
import {
  CalendarClock,
  CalendarDays,
  Clock,
  Dumbbell,
  Repeat,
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
  d.setHours(0, 0, 0, 0);
  // Monday-first week.
  const day = (d.getDay() + 6) % 7;
  return new Date(d.getTime() - day * DAY_MS);
}

function timeLabel(value: Date): string {
  return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" }).format(value);
}

export default async function CalendarPage() {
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

  const db = getDb();
  const [rows, teamRows] = await Promise.all([
    db
      .select()
      .from(trainingSessions)
      .where(eq(trainingSessions.clubId, workspace.club.id))
      .orderBy(asc(trainingSessions.startsAt)),
    db
      .select({ id: teams.id, name: teams.name })
      .from(teams)
      .where(eq(teams.clubId, workspace.club.id)),
  ]);
  const teamNames = new Map(teamRows.map((team) => [team.id, team.name]));

  const now = new Date();
  const weekStart = startOfWeek(now);
  const weekEnd = new Date(weekStart.getTime() + 7 * DAY_MS);
  const days = Array.from({ length: 7 }, (_, i) => new Date(weekStart.getTime() + i * DAY_MS));

  const sessions = rows.map((row) => ({
    id: row.id,
    title: row.title,
    startsAt: new Date(row.startsAt),
    endsAt: row.endsAt ? new Date(row.endsAt) : null,
    status: row.sessionStatus,
    teamName: row.teamId ? teamNames.get(row.teamId) ?? "Team" : "All squads",
  }));

  const thisWeek = sessions.filter((s) => s.startsAt >= weekStart && s.startsAt < weekEnd);
  const upcoming = sessions.filter((s) => s.startsAt >= now);
  const squadsInvolved = new Set(thisWeek.map((s) => s.teamName)).size;

  return (
    <div className="tb-page">
      <div className="tb-page__head">
        <div>
          <div className="tb-row" style={{ gap: "var(--d-space-sm)" }}>
            <h1>Calendar &amp; Training</h1>
            <Badge tone="mint">Live Ops</Badge>
          </div>
          <p>Plan club activities, coordinate training, and keep athletes and coaches in sync.</p>
        </div>
        <div className="tb-dash-toolbar">
          <span className="tb-dash-select" aria-label="Season">
            <Repeat size={20} aria-hidden="true" />
            Current season
          </span>
          <span className="tb-dash-select" aria-label="Week">
            <CalendarDays size={20} aria-hidden="true" />
            {formatDate(weekStart, { day: "numeric", month: "short" })} –{" "}
            {formatDate(new Date(weekEnd.getTime() - DAY_MS), { day: "numeric", month: "short" })}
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
          <p className="tb-stat__sub">{thisWeek.length} in the current week</p>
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
          <p className="tb-stat__sub">Squads with sessions this week</p>
        </div>
      </section>

      <Card>
        <div className="tb-cardhead">
          <div>
            <h2>This Week</h2>
            <p className="tb-dash-caption">Training sessions recorded for {workspace.club.name}</p>
          </div>
          <Badge tone="slate">{thisWeek.length} sessions</Badge>
        </div>

        <div className="tb-cal-grid">
          {days.map((day) => {
            const daySessions = thisWeek.filter(
              (s) => s.startsAt >= day && s.startsAt < new Date(day.getTime() + DAY_MS),
            );
            const isToday = day.toDateString() === now.toDateString();
            return (
              <div
                className={isToday ? "tb-cal-day tb-cal-day--today" : "tb-cal-day"}
                key={day.toISOString()}
              >
                <div className="tb-cal-day__head">
                  <span className="tb-cal-day__dow">
                    {day.toLocaleDateString("en-GB", { weekday: "short" })}
                  </span>
                  <span className="tb-cal-day__num">{day.getDate()}</span>
                </div>
                <div className="tb-cal-day__body">
                  {daySessions.length === 0 ? (
                    <span className="tb-cal-day__empty">—</span>
                  ) : (
                    daySessions.map((s) => (
                      <div className="tb-cal-chip" key={s.id}>
                        <span className="tb-cal-chip__time">{timeLabel(s.startsAt)}</span>
                        <span className="tb-cal-chip__title">{s.title}</span>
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
            <h2>All Training Sessions</h2>
            <p className="tb-dash-caption">Every session recorded for this club</p>
          </div>
          <Badge tone="slate">{rows.length} recorded</Badge>
        </div>
        {rows.length === 0 ? (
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
                      {session.startsAt.toLocaleDateString("en-GB", { weekday: "short" })}
                    </span>
                    <span className="tb-dash-datepill__day">{session.startsAt.getDate()}</span>
                    <span className="tb-dash-datepill__mon">
                      {session.startsAt.toLocaleDateString("en-GB", { month: "short" })}
                    </span>
                  </div>
                  <div className="tb-dash-row__body">
                    <div className="tb-dash-row__meta">
                      <span>{timeLabel(session.startsAt)}</span>
                      <span>•</span>
                      <span>{session.teamName}</span>
                    </div>
                    <p className="tb-dash-row__title">{session.title}</p>
                    <p className="tb-dash-row__sub">
                      <Clock size={16} aria-hidden="true" />
                      {formatDate(session.startsAt)}
                      {session.endsAt ? ` · ends ${timeLabel(session.endsAt)}` : ""}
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
