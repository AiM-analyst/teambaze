import { Alert, Badge, Card, EmptyState } from "@teambaze/ui";
import { getDb, getPlayerTrainingCalendar } from "@teambaze/database";
import { CalendarDays } from "lucide-react";
import { getPlayerPortal } from "../../../../lib/player-portal";
import { formatDate } from "../../../../lib/club-workspace-format";

/**
 * Player Training Calendar — Player Flow screen 4.
 *
 * Built from the approved design (TeamBaze training calendar) on existing
 * TeamBaze tokens. Sessions are real rows scoped to the player's teams;
 * marks are the player's OWN attendance records.
 *
 * HONESTY RULE: RSVP (confirm/decline) has no write path yet — the page says
 * so instead of rendering a button that does nothing.
 */
export const dynamic = "force-dynamic";

function timeRange(startsAt: Date, endsAt: Date | null): string {
  const start = formatDate(startsAt, { hour: "2-digit", minute: "2-digit" });
  if (!endsAt) return start;
  return `${start} – ${formatDate(endsAt, { hour: "2-digit", minute: "2-digit" })}`;
}

const STATUS_TONE: Record<string, "mint" | "warning" | "danger" | "slate" | "periwinkle"> = {
  present: "mint",
  late: "warning",
  absent: "danger",
  excused: "slate",
};

function markBadge(status: string | null) {
  if (!status) return <Badge tone="slate">Not marked</Badge>;
  return (
    <Badge tone={STATUS_TONE[status] ?? "slate"}>
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </Badge>
  );
}

export default async function PlayerTrainingPage() {
  const portal = await getPlayerPortal();
  if (!portal) {
    return (
      <div className="tb-page">
        <Alert tone="warning" title="Player Portal not available">
          You need an active club membership to view your training calendar.
        </Alert>
      </div>
    );
  }

  const { workspace } = portal;
  const club = workspace.club;
  if (!club) {
    return (
      <div className="tb-page">
        <Alert tone="warning" title="No active club">
          You need an active club membership to view your training calendar.
        </Alert>
      </div>
    );
  }

  let calendar;
  try {
    calendar = await getPlayerTrainingCalendar(getDb(), club.id, workspace.user.id);
  } catch {
    return (
      <div className="tb-page">
        <Alert tone="danger" title="Calendar unavailable">
          We couldn&apos;t load your training calendar. Reload to try again; if
          it keeps happening, contact your club administrator.
        </Alert>
      </div>
    );
  }

  return (
    <div className="tb-page">
      <header className="tb-page__head">
        <div>
          <h1>Training Calendar</h1>
          <p>
            {calendar.upcoming.length
              ? `${calendar.upcoming.length} upcoming ${
                  calendar.upcoming.length === 1 ? "session" : "sessions"
                } for your teams.`
              : `Sessions scheduled for your teams at ${club.name}.`}
          </p>
        </div>
        <span className="tb-dash-select" aria-label="Today">
          <CalendarDays size={20} aria-hidden="true" />
          {formatDate(new Date(), { weekday: "short", day: "numeric", month: "short", year: "numeric" })}
        </span>
      </header>

      <Alert tone="info" title="RSVP not available yet">
        Confirming or declining sessions (RSVP) has no write path in the club
        system yet — your coach records attendance after each session, and it
        shows here.
      </Alert>

      {/* ---- Upcoming ---- */}
      <Card>
        <div className="tb-cardhead">
          <div>
            <h2>Upcoming Sessions</h2>
            <p className="tb-dash-caption">Scheduled for you</p>
          </div>
          <span className="tb-dash-caption">
            {calendar.upcoming.length} scheduled
          </span>
        </div>
        {calendar.upcoming.length ? (
          <div className="tb-stack">
            {calendar.upcoming.map((session) => (
              <div
                key={session.sessionId}
                className="tb-row"
                style={{ justifyContent: "space-between", gap: "var(--d-space-sm)", flexWrap: "wrap" }}
              >
                <div>
                  <strong>{session.title}</strong>
                  <p className="tb-dash-caption">
                    {formatDate(session.startsAt, {
                      weekday: "short",
                      day: "numeric",
                      month: "short",
                    })}{" "}
                    · {timeRange(session.startsAt, session.endsAt)}
                    {session.venueName ? ` · ${session.venueName}` : ""}
                  </p>
                </div>
                <div className="tb-row" style={{ gap: "var(--d-space-xs)" }}>
                  {session.teamName && <Badge tone="periwinkle">{session.teamName}</Badge>}
                  {markBadge(session.myAttendanceStatus)}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            title="No upcoming sessions"
            description="Training sessions for your teams will appear here once scheduled."
          />
        )}
      </Card>

      {/* ---- Recent history ---- */}
      <Card>
        <div className="tb-cardhead">
          <div>
            <h2>Recent Sessions</h2>
            <p className="tb-dash-caption">Your attendance marks</p>
          </div>
        </div>
        {calendar.recentPast.length ? (
          <div className="tb-stack">
            {calendar.recentPast.map((session) => (
              <div
                key={session.sessionId}
                className="tb-row"
                style={{ justifyContent: "space-between", gap: "var(--d-space-sm)", flexWrap: "wrap" }}
              >
                <div>
                  <strong>{session.title}</strong>
                  <p className="tb-dash-caption">
                    {formatDate(session.startsAt, {
                      weekday: "short",
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}{" "}
                    · {timeRange(session.startsAt, session.endsAt)}
                    {session.teamName ? ` · ${session.teamName}` : ""}
                  </p>
                </div>
                {markBadge(session.myAttendanceStatus)}
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            title="No session history yet"
            description="Once past sessions are recorded, your attendance marks appear here."
          />
        )}
      </Card>
    </div>
  );
}