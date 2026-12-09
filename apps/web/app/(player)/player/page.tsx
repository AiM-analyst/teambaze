import { Alert, Badge, Card, EmptyState, ProgressBar } from "@teambaze/ui";
import Link from "next/link";
import { Fragment } from "react";
import {
  getDb,
  getPlayerPerformanceSummary,
  getPlayerPortalSummary,
} from "@teambaze/database";
import { CalendarCheck, Receipt, UsersRound } from "lucide-react";
import { getPlayerPortal } from "../../../lib/player-portal";
import {
  formatCount,
  formatDate,
  formatRelativeDay,
} from "../../../lib/club-workspace-format";

/**
 * Player Dashboard — Player Flow screen 1.
 *
 * Built from the approved design (TeamBaze player dashboard) on the existing
 * TeamBaze tokens and component set.
 *
 * HONESTY RULE: every figure here comes from a real row — club membership,
 * team memberships, fixtures, training sessions, attendance marks, invoices
 * and notifications. The design's batting average, dismissals, match-fitness
 * ring and availability toggle have no backing table yet, so this screen
 * renders an explicit "not tracked yet" state for them instead of a number.
 * Nothing is invented.
 */
export const dynamic = "force-dynamic";

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] || name;
}

function formatMinor(amountMinor: number, currency: string | null): string {
  const value = (amountMinor / 100).toLocaleString("en-GB", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return currency ? `${currency === "GBP" ? "£" : currency + " "}${value}` : value;
}

function timeRange(startsAt: Date, endsAt: Date | null): string {
  const start = formatDate(startsAt, { hour: "2-digit", minute: "2-digit" });
  if (!endsAt) return start;
  const end = formatDate(endsAt, { hour: "2-digit", minute: "2-digit" });
  return `${start} – ${end}`;
}

export default async function PlayerOverviewPage() {
  const portal = await getPlayerPortal();
  if (!portal) {
    return (
      <div className="tb-page">
        <Alert tone="warning" title="Player Portal not available">
          You need an active club membership to view your player dashboard.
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
          You need an active club membership to view your dashboard.
        </Alert>
      </div>
    );
  }

  let data;
  let perf;
  try {
    [data, perf] = await Promise.all([
      getPlayerPortalSummary(getDb(), club.id, workspace.user.id),
      getPlayerPerformanceSummary(getDb(), club.id, workspace.user.id),
    ]);
  } catch {
    return (
      <div className="tb-page">
        <Alert tone="danger" title="Dashboard unavailable">
          We couldn&apos;t load your player data. Reload to try again; if it keeps
          happening, contact your club administrator.
        </Alert>
      </div>
    );
  }

  const next = data.nextFixture;
  const membershipStatus = data.membership?.membershipStatus ?? "none";
  const primaryTeam = data.teams[0] ?? null;

  return (
    <div className="tb-page">
      {/* ---- Header ---- */}
      <header className="tb-page__head">
        <div>
          <h1>Welcome back, {firstName(workspace.user.name)}</h1>
          <p>
            {primaryTeam
              ? `${primaryTeam.name}${
                  primaryTeam.jerseyNumber != null
                    ? ` · Cap #${String(primaryTeam.jerseyNumber).padStart(2, "0")}`
                    : ""
                } — ${club.name}.`
              : `Your player overview at ${club.name}.`}
          </p>
        </div>
        <div className="tb-dash-toolbar">
          <span className="tb-dash-select" aria-label="Today">
            <CalendarCheck size={20} aria-hidden="true" />
            {formatDate(new Date(), {
              weekday: "short",
              day: "numeric",
              month: "short",
              year: "numeric",
            })}
          </span>
          <span className="tb-dash-select" aria-label="Club membership status">
            <UsersRound size={20} aria-hidden="true" />
            {membershipStatus === "active"
              ? "Active member"
              : membershipStatus === "pending"
                ? "Membership pending"
                : "No membership"}
          </span>
        </div>
      </header>

      {membershipStatus !== "active" && (
        <Alert tone="info" title="Membership not active">
          Your club membership is{" "}
          {membershipStatus === "pending" ? "awaiting approval" : "not set up"}. Some
          screens fill in automatically once it is approved by the club.
        </Alert>
      )}

      {/* ---- KPI tiles ---- */}
      <section className="tb-kpis" aria-label="Player metrics">
        <div className="tb-stat">
          <span className="tb-stat__label">Attendance</span>
          <div className="tb-stat__value">
            {data.attendance.attendedRate != null
              ? `${data.attendance.attendedRate}%`
              : "—"}
          </div>
          <div className="tb-row" style={{ gap: "var(--d-space-xs)" }}>
            {data.attendance.total > 0 ? (
              <Badge tone="mint">
                {formatCount(data.attendance.present + data.attendance.late)} of{" "}
                {formatCount(data.attendance.total)} attended
              </Badge>
            ) : (
              <Badge tone="slate">No marks yet</Badge>
            )}
          </div>
          <ProgressBar
            value={data.attendance.attendedRate ?? 0}
            label="Attendance rate"
          />
        </div>

        <div className="tb-stat">
          <span className="tb-stat__label">Upcoming Fixtures</span>
          <div className="tb-stat__value">
            {formatCount(data.upcomingFixtures.length)}
          </div>
          <div className="tb-row" style={{ gap: "var(--d-space-xs)" }}>
            <Badge tone="slate">Scheduled</Badge>
          </div>
          <p className="tb-stat__sub">Matches still to be played</p>
        </div>

        <div className="tb-stat">
          <span className="tb-stat__label">Training Sessions</span>
          <div className="tb-stat__value">
            {formatCount(data.upcomingTraining.length)}
          </div>
          <div className="tb-row" style={{ gap: "var(--d-space-xs)" }}>
            <Badge tone="slate">Next 3</Badge>
          </div>
          <p className="tb-stat__sub">Sessions scheduled for you</p>
        </div>

        <div className="tb-stat">
          <span className="tb-stat__label">Outstanding Dues</span>
          <div className="tb-stat__value">
            {data.finance.outstandingCount > 0
              ? formatMinor(data.finance.outstandingMinor, data.finance.currency)
              : formatMinor(0, data.finance.currency)}
          </div>
          <div className="tb-row" style={{ gap: "var(--d-space-xs)" }}>
            {data.finance.outstandingCount > 0 ? (
              <Badge tone="warning">
                {formatCount(data.finance.outstandingCount)} unpaid{" "}
                {data.finance.outstandingCount === 1 ? "invoice" : "invoices"}
              </Badge>
            ) : (
              <Badge tone="mint">Up to date</Badge>
            )}
          </div>
          <p className="tb-stat__sub">
            {formatCount(data.finance.paidCount)} invoices settled
          </p>
        </div>
      </section>

      {/* ---- Performance figures (real rows now — migration 0008) ---- */}
      <Card>
        <div className="tb-cardhead">
          <div>
            <h2>Performance</h2>
            <p className="tb-dash-caption">Your recorded season figures</p>
          </div>
          {perf.injury.status && perf.injury.status !== "cleared" && (
            <Badge tone="warning">
              {perf.injury.status === "recovering" ? "Recovering" : "Injury active"}
              {perf.injury.expectedReturnDate
                ? ` · expected back ${perf.injury.expectedReturnDate}`
                : ""}
            </Badge>
          )}
        </div>
        {perf.season ? (
          <dl className="tb-kv">
            <dt>Appearances</dt>
            <dd>{formatCount(perf.season.appearances)}</dd>
            <dt>Minutes played</dt>
            <dd>
              {perf.season.minutesPlayed != null
                ? formatCount(perf.season.minutesPlayed)
                : "—"}
            </dd>
            {Object.entries(perf.season.metrics).map(([key, value]) => (
              <Fragment key={key}>
                <dt>{key}</dt>
                <dd>{String(value)}</dd>
              </Fragment>
            ))}
          </dl>
        ) : (
          <EmptyState
            title="No performance figures yet"
            description="Your coach or club administrator records match performance; figures appear here once recorded."
          />
        )}
      </Card>

      {/* ---- Two columns ---- */}
      <div className="tb-split">
        <div className="tb-stack">
          {/* ---- Next fixture spotlight ---- */}
          <Card>
            <div className="tb-cardhead">
              <div>
                <h2>Next Fixture</h2>
                <p className="tb-dash-caption">Soonest match for your teams</p>
              </div>
              {next?.scheduledAt && (
                <Badge tone="periwinkle">{formatRelativeDay(next.scheduledAt)}</Badge>
              )}
            </div>

            {next ? (
              <div className="tb-stack">
                <div
                  className="tb-row"
                  style={{ gap: "var(--d-space-sm)", flexWrap: "wrap" }}
                >
                  <strong style={{ fontSize: "1.05rem" }}>
                    {next.isHome ? "vs " : "at "}
                    {next.opponent}
                  </strong>
                  <Badge tone={next.isHome ? "mint" : "slate"}>
                    {next.isHome ? "Home" : "Away"}
                  </Badge>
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
                  <dd>{next.venueName ?? "Venue to be confirmed"}</dd>
                  {next.seasonName && (
                    <>
                      <dt>Season</dt>
                      <dd>{next.seasonName}</dd>
                    </>
                  )}
                </dl>
                <Link href={`/player/fixtures/${next.fixtureId}`}>
                  View Match Center →
                </Link>
              </div>
            ) : (
              <EmptyState
                title="No upcoming fixtures"
                description="When a club administrator schedules a match for one of your teams, it will appear here."
              />
            )}
          </Card>

          {/* ---- Upcoming training ---- */}
          <Card>
            <div className="tb-cardhead">
              <div>
                <h2>Upcoming Training</h2>
                <p className="tb-dash-caption">Sessions scheduled next</p>
              </div>
              <span className="tb-dash-caption">
                {formatCount(data.upcomingTraining.length)} scheduled
              </span>
            </div>
            {data.upcomingTraining.length ? (
              <div className="tb-stack">
                {data.upcomingTraining.map((session) => (
                  <div key={session.sessionId} className="tb-row" style={{ justifyContent: "space-between", gap: "var(--d-space-sm)", flexWrap: "wrap" }}>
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
                    {session.teamName && <Badge tone="slate">{session.teamName}</Badge>}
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
        </div>

        <div className="tb-stack">
          {/* ---- My teams ---- */}
          <Card>
            <div className="tb-cardhead">
              <div>
                <h2>My Teams</h2>
                <p className="tb-dash-caption">Active team memberships</p>
              </div>
              <span className="tb-dash-caption">
                {formatCount(data.teams.length)} {data.teams.length === 1 ? "team" : "teams"}
              </span>
            </div>
            {data.teams.length ? (
              <dl className="tb-kv">
                {data.teams.map((team) => (
                  <div key={team.teamId} className="tb-row" style={{ justifyContent: "space-between", gap: "var(--d-space-sm)" }}>
                    <dt style={{ margin: 0 }}>{team.name}</dt>
                    <dd style={{ margin: 0 }}>
                      {team.jerseyNumber != null
                        ? `Cap #${String(team.jerseyNumber).padStart(2, "0")}`
                        : "No cap number"}{" "}
                      · since {formatDate(team.joinedAt, { year: "numeric", month: "short" })}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : (
              <EmptyState
                title="No teams yet"
                description="A club administrator adds you to teams in Members & Teams. You will appear here automatically."
              />
            )}
          </Card>

          {/* ---- Squad notices ---- */}
          <Card>
            <div className="tb-cardhead">
              <div>
                <h2>Squad Notices</h2>
                <p className="tb-dash-caption">Notifications addressed to you</p>
              </div>
              <span className="tb-dash-caption">
                {formatCount(data.notices.length)} recent
              </span>
            </div>
            {data.notices.length ? (
              <div className="tb-stack">
                {data.notices.map((notice) => (
                  <div key={notice.id}>
                    <div className="tb-row" style={{ justifyContent: "space-between", gap: "var(--d-space-sm)" }}>
                      <strong>{notice.subject ?? "Notice"}</strong>
                      <span className="tb-dash-caption">
                        {formatRelativeDay(notice.createdAt)}
                      </span>
                    </div>
                    {notice.body && <p className="tb-dash-caption">{notice.body}</p>}
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                title="No notices"
                description="Club announcements sent to you will appear here."
              />
            )}
          </Card>

          {/* ---- Dues ---- */}
          <Card>
            <div className="tb-cardhead">
              <div>
                <h2>Dues &amp; Payments</h2>
                <p className="tb-dash-caption">Invoices billed to you</p>
              </div>
              <Receipt size={20} aria-hidden="true" />
            </div>
            <dl className="tb-kv">
              <dt>Outstanding</dt>
              <dd>
                {data.finance.outstandingCount > 0
                  ? `${formatMinor(data.finance.outstandingMinor, data.finance.currency)} across ${formatCount(
                      data.finance.outstandingCount,
                    )} ${data.finance.outstandingCount === 1 ? "invoice" : "invoices"}`
                  : "Nothing outstanding"}
              </dd>
              <dt>Settled</dt>
              <dd>{formatCount(data.finance.paidCount)} paid</dd>
            </dl>
          </Card>
        </div>
      </div>
    </div>
  );
}
