import { Alert, Badge, Card, EmptyState } from "@teambaze/ui";
import { getDb, getPlayerFixtureDetail } from "@teambaze/database";
import { Goal } from "lucide-react";
import { getPlayerPortal } from "../../../../../lib/player-portal";
import { formatDate, initials } from "../../../../../lib/club-workspace-format";

/**
 * Player Fixture Details — Match Center screen.
 *
 * Built from the approved design on existing TeamBaze tokens. Everything
 * shown comes from real columns: fixture, teams, venue, season and
 * competition.
 *
 * HONESTY RULE: weather forecasts, the Confirmed Starting XI / batting
 * order, coach matchday broadcasts, kit specifications, matchday fees and
 * readiness acknowledgement have no backing tables or write paths yet —
 * the page lists them as not tracked instead of inventing them.
 */
export const dynamic = "force-dynamic";

const STATUS_LABEL: Record<string, string> = {
  scheduled: "Scheduled",
  in_progress: "In play",
  completed: "Completed",
  postponed: "Postponed",
  cancelled: "Cancelled",
};

function statusTone(status: string): "mint" | "warning" | "danger" | "slate" {
  if (status === "scheduled") return "slate";
  if (status === "in_progress") return "mint";
  if (status === "completed") return "slate";
  return "danger";
}

export default async function PlayerFixtureDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const portal = await getPlayerPortal();
  if (!portal) {
    return (
      <div className="tb-page">
        <Alert tone="warning" title="Player Portal not available">
          You need an active club membership to view fixtures.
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
          You need an active club membership to view fixtures.
        </Alert>
      </div>
    );
  }

  const { id } = await params;
  let fixture;
  try {
    fixture = await getPlayerFixtureDetail(getDb(), club.id, workspace.user.id, id);
  } catch {
    fixture = null;
  }

  if (!fixture) {
    return (
      <div className="tb-page">
        <header className="tb-page__head">
          <div>
            <h1>Match Center</h1>
            <p>{club.name}</p>
          </div>
          <Goal size={20} aria-hidden="true" />
        </header>
        <Alert tone="warning" title="Fixture unavailable">
          This fixture is not one of your teams&apos; fixtures, or it does
          not exist. Open it from your Overview to browse the fixtures you
          play.
        </Alert>
      </div>
    );
  }

  const isHome = fixture.homeTeamId === fixture.myTeamId;
  const myName = isHome ? fixture.homeTeamName : fixture.awayTeamName;
  const opponentName = isHome ? fixture.awayTeamName : fixture.homeTeamName;

  return (
    <div className="tb-page">
      <header className="tb-page__head">
        <div>
          <h1>Match Center</h1>
          <p>
            {fixture.seasonName ? ` · ${fixture.seasonName}` : ""}
          </p>
        </div>
        <Badge tone={statusTone(fixture.fixtureStatus)}>
          {STATUS_LABEL[fixture.fixtureStatus] ?? fixture.fixtureStatus}
        </Badge>
      </header>

      {/* ---- Fixture hero ---- */}
      <Card>
        <div className="tb-cardhead">
          <div>
            <h2>
              {isHome ? "Home" : "Away"} fixture — {myName ?? "Your team"}
            </h2>
            <p className="tb-dash-caption">
              {opponentName ?? "Opponent to be confirmed"}
            </p>
          </div>
        </div>
        <div className="tb-row" style={{ justifyContent: "center", gap: "var(--d-space-lg)", flexWrap: "wrap", padding: "var(--d-space-md) 0" }}>
          <div style={{ textAlign: "center" }}>
            <span
              aria-hidden="true"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                width: 48,
                height: 48,
                borderRadius: "var(--d-radius-pill, 999px)",
                background: "var(--d-color-primary-soft, #e8ecff)",
                color: "var(--d-color-primary, #4f5de0)",
                fontWeight: 700,
              }}
            >
              {initials(fixture.homeTeamName ?? "?")}
            </span>
            <p style={{ margin: "var(--d-space-xs) 0 0" }}>{fixture.homeTeamName ?? "Home team"}</p>
          </div>
          <div style={{ textAlign: "center" }}>
            <p className="tb-dash-caption">
              {fixture.scheduledAt
                ? formatDate(fixture.scheduledAt, {
                    weekday: "short",
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })
                : "Kick-off time to be confirmed"}
            </p>
            <p>vs</p>
          </div>
          <div style={{ textAlign: "center" }}>
            <span
              aria-hidden="true"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                width: 48,
                height: 48,
                borderRadius: "var(--d-radius-pill, 999px)",
                background: "var(--d-color-surface-alt, #eef1f6)",
                color: "var(--d-color-ink-soft, #444a55)",
                fontWeight: 700,
              }}
            >
              {initials(fixture.awayTeamName ?? "?")}
            </span>
            <p style={{ margin: "var(--d-space-xs) 0 0" }}>{fixture.awayTeamName ?? "Away team"}</p>
          </div>
        </div>
        <dl className="tb-kv">
          <dt>Venue</dt>
          <dd>{fixture.venueName ?? "Venue to be confirmed"}</dd>
          <dt>Status</dt>
          <dd>{STATUS_LABEL[fixture.fixtureStatus] ?? fixture.fixtureStatus}</dd>
          {fixture.seasonName && (
            <>
              <dt>Season</dt>
              <dd>{fixture.seasonName}</dd>
            </>
          )}
        </dl>
      </Card>

      {/* ---- Honest gaps ---- */}
      <Alert tone="info" title="Not tracked yet">
        Weather forecasts, the confirmed starting XI, coach matchday
        broadcasts, kit specifications, matchday fees and readiness
        acknowledgement have no data source in the club system yet, so they
        are not shown here rather than guessed.
      </Alert>

      <Card>
        <div className="tb-cardhead">
          <div>
            <h2>Matchday announcements</h2>
            <p className="tb-dash-caption">Notices your club has sent you</p>
          </div>
        </div>
        <EmptyState
          title="Open your Announcements"
          description="Club notices and matchday updates arrive on your Announcements page."
        />
      </Card>
    </div>
  );
}