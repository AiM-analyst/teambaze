import { redirect } from "next/navigation";
import { Alert, Badge, Card, EmptyState, ProgressBar } from "@teambaze/ui";
import { getCoachDashboard, getDb, type CoachFixture } from "@teambaze/database";
import {
  CalendarCheck,
  CalendarDays,
  Dumbbell,
  Timer,
  UsersRound,
} from "lucide-react";
import { getCoachWorkspace } from "../../../lib/coach-workspace";
import {
  formatCount,
  formatDate,
  formatRelativeDay,
} from "../../../lib/club-workspace-format";

/**
 * Coach Dashboard — Coach Flow screen 1.
 *
 * Built from the approved design (TeamBaze/coach-flow-1-dashboard.html) on the
 * existing TeamBaze tokens and component set.
 *
 * HONESTY RULE: every figure here comes from a real row. The design shows
 * fitness status (fit/doubtful/resting), league rank, weather and scouting
 * notes; none of those have a backing table yet, so this screen renders an
 * explicit empty state for them instead of a number. Nothing is invented.
 */
export const dynamic = "force-dynamic";

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] || name;
}

function opponentFor(fixture: CoachFixture, squadId: string | null): string {
  if (!squadId) return fixture.awayTeamName ?? fixture.homeTeamName ?? "Opponent TBD";
  return squadId === fixture.homeTeamId
    ? fixture.awayTeamName ?? "Opponent TBD"
    : fixture.homeTeamName ?? "Opponent TBD";
}

function venueFor(fixture: CoachFixture): string {
  return fixture.venueName ?? "Venue to be confirmed";
}

export default async function CoachOverviewPage() {
  const coach = await getCoachWorkspace();
  if (!coach) {
    return (
      <div className="tb-page">
        <Alert tone="warning" title="Coach access not set up">
          This workspace is for coaching staff. Ask your club administrator to assign
          you a squad.
        </Alert>
      </div>
    );
  }

  const { workspace } = coach;
  if (workspace.roles.includes("team_manager") && !workspace.roles.includes("coach")) redirect("/coach/manager");
  // getCoachWorkspace only resolves with an active club; narrow for the type checker.
  const club = workspace.club;
  if (!club) {
    return (
      <div className="tb-page">
        <Alert tone="warning" title="No active club">
          You need an active club membership to view your squads.
        </Alert>
      </div>
    );
  }

  let data;
  try {
    data = await getCoachDashboard(getDb(), club.id, workspace.user.id);
  } catch {
    return (
      <div className="tb-page">
        <Alert tone="danger" title="Dashboard unavailable">
          We couldn&apos;t load your squads. Reload to try again; if it keeps happening,
          contact your club administrator.
        </Alert>
      </div>
    );
  }

  const next = data.nextFixture;
  const hasSquads = data.squadCount > 0;

  return (
    <div className="tb-page">
      {/* ---- Header ---- */}
      <header className="tb-page__head">
        <div>
          <h1>Welcome back, {firstName(workspace.user.name)}</h1>
          <p>
            {hasSquads
              ? `Here is what needs your attention across your ${formatCount(
                  data.squadCount,
                )} assigned ${data.squadCount === 1 ? "squad" : "squads"} at ${
                  club.name
                }.`
              : `No squads are assigned to you at ${club.name} yet.`}
          </p>
        </div>
        <div className="tb-dash-toolbar">
          <span className="tb-dash-select" aria-label="Today">
            <CalendarDays size={20} aria-hidden="true" />
            {formatDate(new Date(), {
              weekday: "short",
              day: "numeric",
              month: "short",
              year: "numeric",
            })}
          </span>
          <span className="tb-dash-select" aria-label="Squads under supervision">
            <UsersRound size={20} aria-hidden="true" />
            {formatCount(data.squadCount)} {data.squadCount === 1 ? "Squad" : "Squads"} ·{" "}
            {formatCount(data.athleteCount)} players
          </span>
        </div>
      </header>

      {!hasSquads && (
        <Alert tone="info" title="No squads assigned">
          A club administrator assigns you to squads in Members &amp; Teams. Until then
          there is no squad data to show — this page will fill in automatically once you
          are assigned.
        </Alert>
      )}

      {/* ---- KPI tiles ---- */}
      <section className="tb-kpis" aria-label="Coaching metrics">
        <div className="tb-stat">
          <div className="tb-row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
            <div>
              <span className="tb-stat__label">Supervised Squads</span>
              <div className="tb-stat__value">{formatCount(data.squadCount)}</div>
            </div>
            <span
              aria-hidden="true"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                width: "2.5rem",
                height: "2.5rem",
                borderRadius: "var(--d-radius-lg)",
                background: "var(--d-surface-low)",
              }}
            >
              <UsersRound size={20} />
            </span>
          </div>
          <div className="tb-row" style={{ gap: "var(--d-space-xs)" }}>
            <Badge tone={hasSquads ? "mint" : "slate"}>
              {hasSquads ? "Active" : "Unassigned"}
            </Badge>
          </div>
          <p className="tb-stat__sub">
            {formatCount(data.athleteCount)} players across your squads
          </p>
        </div>

        <div className="tb-stat">
          <div className="tb-row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
            <div>
              <span className="tb-stat__label">Upcoming Fixtures</span>
              <div className="tb-stat__value">{formatCount(data.upcomingFixtures.length)}</div>
            </div>
            <span
              aria-hidden="true"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                width: "2.5rem",
                height: "2.5rem",
                borderRadius: "var(--d-radius-lg)",
                background: "var(--d-surface-low)",
              }}
            >
              <CalendarCheck size={20} />
            </span>
          </div>
          <div className="tb-row" style={{ gap: "var(--d-space-xs)" }}>
            <Badge tone="slate">Scheduled</Badge>
          </div>
          <p className="tb-stat__sub">Matches still to be played</p>
        </div>

        <div className="tb-stat">
          <div className="tb-row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
            <div>
              <span className="tb-stat__label">Training Sessions</span>
              <div className="tb-stat__value">{formatCount(data.upcomingTraining.length)}</div>
            </div>
            <span
              aria-hidden="true"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                width: "2.5rem",
                height: "2.5rem",
                borderRadius: "var(--d-radius-lg)",
                background: "var(--d-surface-low)",
              }}
            >
              <Dumbbell size={20} />
            </span>
          </div>
          <div className="tb-row" style={{ gap: "var(--d-space-xs)" }}>
            <Badge tone="slate">Next 3</Badge>
          </div>
          <p className="tb-stat__sub">Sessions scheduled for your squads</p>
        </div>

        <div className="tb-stat">
          <div className="tb-row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
            <div>
              <span className="tb-stat__label">Latest Attendance</span>
              <div className="tb-stat__value">
                {data.attendance[0]?.attendanceRate != null
                  ? `${data.attendance[0].attendanceRate}%`
                  : "—"}
              </div>
            </div>
            <span
              aria-hidden="true"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                width: "2.5rem",
                height: "2.5rem",
                borderRadius: "var(--d-radius-lg)",
                background: "var(--d-surface-low)",
              }}
            >
              <Timer size={20} />
            </span>
          </div>
          <div className="tb-row" style={{ gap: "var(--d-space-xs)" }}>
            {data.attendance[0]?.attendanceRate != null ? (
              <Badge tone="mint">
                {formatCount(data.attendance[0].present + data.attendance[0].late)} of{" "}
                {formatCount(data.attendance[0].total)} present
              </Badge>
            ) : (
              <Badge tone="slate">No marks yet</Badge>
            )}
          </div>
          <p className="tb-stat__sub">
            {data.attendance[0]
              ? data.attendance[0].title
              : "No completed sessions recorded"}
          </p>
        </div>
      </section>

      {/* ---- Two columns ---- */}
      <div className="tb-split">
        <div className="tb-stack">
          {/* ---- Next fixture spotlight ---- */}
          <Card>
            <div className="tb-cardhead">
              <div>
                <h2>Next Fixture</h2>
                <p className="tb-dash-caption">Soonest match for your squads</p>
              </div>
              {next?.scheduledAt && (
                <Badge tone="periwinkle">{formatRelativeDay(next.scheduledAt)}</Badge>
              )}
            </div>

            {next ? (
              <div className="tb-stack">
                <div className="tb-row" style={{ gap: "var(--d-space-sm)", flexWrap: "wrap" }}>
                  <strong style={{ fontSize: "1.05rem" }}>
                    {opponentFor(next, next.squadId)}
                  </strong>
                  {next.squadName && <Badge tone="mint">{next.squadName}</Badge>}
                  {next.homeTeamId === next.squadId ? (
                    <Badge tone="slate">Home</Badge>
                  ) : next.awayTeamId === next.squadId ? (
                    <Badge tone="slate">Away</Badge>
                  ) : null}
                </div>
                <dl className="tb-kv">
                  <dt>Kick-off</dt>
                  <dd>
                    {next.scheduledAt
                      ? formatDate(next.scheduledAt, {
                          weekday: "short",
                          day: "numeric",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                        })
                      : "To be confirmed"}
                  </dd>
                  <dt>Venue</dt>
                  <dd>{venueFor(next)}</dd>
                  {next.seasonName && (
                    <>
                      <dt>Season</dt>
                      <dd>{next.seasonName}</dd>
                    </>
                  )}
                </dl>
                <a className="tb-link" href="/coach/fixtures">
                  Open Fixtures &amp; Matchday
                </a>
              </div>
            ) : (
              <EmptyState
                title="No upcoming fixtures"
                description="When a club administrator schedules a match for one of your squads, it will appear here."
              />
            )}
          </Card>

          {/* ---- Supervised squads ---- */}
          <Card>
            <div className="tb-cardhead">
              <div>
                <h2>Supervised Squads</h2>
                <p className="tb-dash-caption">Assigned to you by the club</p>
              </div>
              <span className="tb-dash-caption">
                {formatCount(data.squadCount)} assigned
              </span>
            </div>

            {hasSquads ? (
              <div className="tb-stack">
                {data.squads.map((squad) => (
                  <div className="tb-dash-row" key={squad.teamId}>
                    <div className="tb-dash-row__main">
                      <p className="tb-dash-row__title">{squad.name}</p>
                      <p className="tb-dash-row__sub">
                        {squad.ageGroup ? `${squad.ageGroup} · ` : ""}
                        {formatCount(squad.playerCount)} players ·{" "}
                        {formatCount(squad.coachCount)} coach
                        {squad.coachCount === 1 ? "" : "es"}
                      </p>
                    </div>
                    <div className="tb-dash-row__side">
                      <a className="tb-link" href={`/coach/squads/${squad.teamId}`}>
                        Manage squad
                      </a>
                    </div>
                  </div>
                ))}
                <a className="tb-link" href="/coach/squads">
                  View all squads
                </a>
              </div>
            ) : (
              <EmptyState
                title="No squads assigned"
                description="Squad assignments are made by your club administrator."
              />
            )}
          </Card>

          {/* ---- Training schedule ---- */}
          <Card>
            <div className="tb-cardhead">
              <div>
                <h2>Training Schedule</h2>
                <p className="tb-dash-caption">Next sessions for your squads</p>
              </div>
            </div>

            {data.upcomingTraining.length ? (
              <div className="tb-stack">
                {data.upcomingTraining.map((session) => (
                  <div className="tb-dash-row" key={session.id}>
                    <div className="tb-dash-row__main">
                      <p className="tb-dash-row__title">{session.title}</p>
                      <p className="tb-dash-row__sub">
                        {formatDate(session.startsAt, {
                          weekday: "short",
                          day: "numeric",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                        {session.teamName ? ` · ${session.teamName}` : ""}
                        {session.venueName ? ` · ${session.venueName}` : ""}
                      </p>
                      {session.description && (
                        <p className="tb-dash-row__sub">{session.description}</p>
                      )}
                    </div>
                    <div className="tb-dash-row__side">
                      {session.squadPlayerCount > 0 ? (
                        <span className="tb-dash-caption">
                          {formatCount(session.confirmed)} / {formatCount(session.squadPlayerCount)}{" "}
                          marked
                        </span>
                      ) : (
                        <span className="tb-dash-caption">Attendance not marked</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                title="No sessions scheduled"
                description="Training sessions scheduled for your squads will appear here."
              />
            )}
          </Card>
        </div>

        {/* ---- Right column ---- */}
        <div className="tb-stack">
          {/* ---- Recent attendance ---- */}
          <Card>
            <div className="tb-cardhead">
              <div>
                <h2>Recent Attendance</h2>
                <p className="tb-dash-caption">Completed sessions</p>
              </div>
            </div>

            {data.attendance.length ? (
              <div className="tb-stack">
                {data.attendance.map((roll) => (
                  <div key={roll.sessionId} className="tb-stack" style={{ gap: "var(--d-space-xs)" }}>
                    <div className="tb-row" style={{ justifyContent: "space-between" }}>
                      <span className="tb-dash-caption">{roll.title}</span>
                      <strong>
                        {roll.attendanceRate != null ? `${roll.attendanceRate}%` : "—"}
                      </strong>
                    </div>
                    {roll.attendanceRate != null ? (
                      <ProgressBar
                        value={roll.attendanceRate}
                        label={`${roll.title} attendance`}
                      />
                    ) : (
                      <span className="tb-dash-caption">No attendance marks recorded</span>
                    )}
                    <p className="tb-dash-caption">
                      {roll.total === 0
                        ? formatDate(roll.startsAt, { day: "numeric", month: "short" })
                        : `${formatCount(roll.present + roll.late)} present · ${formatCount(
                            roll.absent,
                          )} absent · ${formatCount(roll.excused)} excused`}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                title="No attendance recorded"
                description="Attendance appears here once a completed session has been marked for one of your squads."
              />
            )}
          </Card>

          {/* ---- Recent results ---- */}
          <Card>
            <div className="tb-cardhead">
              <div>
                <h2>Recent Results</h2>
                <p className="tb-dash-caption">Played matches for your squads</p>
              </div>
            </div>

            {data.recentResults.length ? (
              <div className="tb-stack">
                {data.recentResults.map((result) => (
                  <div className="tb-dash-row" key={result.id}>
                    <div className="tb-dash-row__main">
                      <p className="tb-dash-row__title">
                        vs {opponentFor(result, result.squadId)}
                      </p>
                      <p className="tb-dash-row__sub">
                        {result.scheduledAt
                          ? formatDate(result.scheduledAt, {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })
                          : "Date to be confirmed"}
                        {result.venueName ? ` · ${result.venueName}` : ""}
                      </p>
                      {result.resultSummary && (
                        <p className="tb-dash-row__sub">{result.resultSummary}</p>
                      )}
                    </div>
                    <div className="tb-dash-row__side">
                      {result.homeScore || result.awayScore ? (
                        <Badge tone="mint">
                          {result.homeScore ?? "—"} – {result.awayScore ?? "—"}
                        </Badge>
                      ) : (
                        <Badge tone="slate">Score not recorded</Badge>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                title="No results yet"
                description="Completed matches for your squads will appear here with their scores."
              />
            )}
          </Card>

          {/* ---- Not backed by data yet ---- */}
          <Card>
            <div className="tb-cardhead">
              <div>
                <h2>Player Availability</h2>
                <p className="tb-dash-caption">Fit · doubtful · resting</p>
              </div>
            </div>
            <Alert tone="info" title="Not recorded yet">
              The design calls for a fitness snapshot per squad. TeamBaze has no
              availability table yet, so nothing is shown rather than a guessed figure.
              This arrives with the Squad Details screen.
            </Alert>
          </Card>

          <Card>
            <div className="tb-cardhead">
              <div>
                <h2>Squad Notices</h2>
                <p className="tb-dash-caption">Messages to your squads</p>
              </div>
            </div>
            <EmptyState
              title="No notices sent"
              description="Broadcast notices to a squad are not built yet. This panel stays empty until they are."
            />
          </Card>
        </div>
      </div>
    </div>
  );
}