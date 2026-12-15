import { notFound } from "next/navigation";
import { Alert, Badge, Card, EmptyState } from "@teambaze/ui";
import { getCoachFixture, getCoachFixtureLineup, getCricketScorecard, getDb, listCoachFixtureAvailability } from "@teambaze/database";
import { CricketMatchView } from "../../../../../components/fixtures/CricketMatchView";
import { FixtureLineup } from "../../../../../components/fixtures/FixtureLineup";
import { ArrowLeft, MapPin, ShieldCheck } from "lucide-react";
import { getCoachWorkspace } from "../../../../../lib/coach-workspace";
import { formatDate } from "../../../../../lib/club-workspace-format";

/**
 * Fixture Details — Coach Flow screen 6 (design supplied by the user:
 * matchday command view with lineups, officials, weather and venue panels).
 *
 * Renders ONLY real fixture columns: teams, venue (name/address/capacity),
 * season, scheduled/completed dates, status, scores and result summary.
 * Officials, weather, pitch report and equipment logistics have no
 * backing schema, so those panels are honest "not tracked yet" states —
 * when the product starts receiving real data for them, the same panels can
 * switch over without redesign.
 *
 * ACCESS: getCoachWorkspace() + getCoachFixture(), which enforces club AND
 * squad scoping server-side — a fixture id from another club, or one not
 * involving this coach's squads, renders notFound().
 */
export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ fixtureId: string }>;
}

const STATUS_LABEL: Record<string, string> = {
  scheduled: "Scheduled",
  rescheduled: "Rescheduled",
  completed: "Completed",
  cancelled: "Cancelled",
  postponed: "Postponed",
};

function panel(title: string, description: string) {
  return (
    <Card>
      <EmptyState title={title} description={description} />
    </Card>
  );
}

export default async function FixtureDetailsPage({ params }: Props) {
  const { fixtureId } = await params;
  const coach = await getCoachWorkspace();
  if (!coach) {
    return (
      <div className="tb-page">
        <Alert tone="warning" title="Coach access not set up">
          This workspace is for coaching staff. Ask your club administrator to assign you a squad.
        </Alert>
      </div>
    );
  }

  const { workspace } = coach;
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

  // null = fixture not in this club, or none of its sides is your squad.
  const fixture = await getCoachFixture(getDb(), club.id, workspace.user.id, fixtureId);
  if (fixture === null) notFound();

  const scorecard = fixture.fixtureStatus === "completed"
    ? (await getCricketScorecard(getDb(), club.id, fixtureId))?.published ?? null : null;
  const scope = fixture.squadId
    ? { clubId: club.id, fixtureId, teamId: fixture.squadId, coachId: workspace.user.id }
    : null;
  const [availability, lineup] = scope
    ? await Promise.all([listCoachFixtureAvailability(getDb(), scope), getCoachFixtureLineup(getDb(), scope)])
    : [[], null] as const;
  const selectionOpen = Boolean(
    fixture.scheduledAt && fixture.scheduledAt > new Date() &&
    (fixture.fixtureStatus === "scheduled" || fixture.fixtureStatus === "rescheduled"),
  );

  const availabilityLabels = {
    available: "Available", tentative: "Tentative", unavailable: "Unavailable", pending: "Awaiting response",
  };
  const squadIsHome = fixture.squadId === fixture.homeTeamId;
  const hasScores =
    fixture.homeScore != null && fixture.awayScore != null && fixture.fixtureStatus === "completed";
  const homeNum = Number(fixture.homeScore);
  const awayNum = Number(fixture.awayScore);
  const outcome = hasScores && Number.isFinite(homeNum) && Number.isFinite(awayNum)
    ? squadIsHome
      ? homeNum > awayNum
        ? "W"
        : homeNum < awayNum
          ? "L"
          : "D"
      : awayNum > homeNum
        ? "W"
        : awayNum < homeNum
          ? "L"
          : "D"
    : null;

  return (
    <div className="tb-page">
      <a
        className="tb-link"
        href="/coach/fixtures"
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: "0.375rem",
          marginBottom: "var(--d-space-sm)",
          fontSize: "var(--d-font-label-md, 0.75rem)",
          fontWeight: 600,
        }}
      >
        <ArrowLeft size={14} aria-hidden="true" />
        Fixtures &amp; Matchday
      </a>

      {/* Matchday header — real fixture rows only */}
      <header
        style={{
          padding: "var(--d-space-lg)",
          borderRadius: "var(--d-radius-xl, 0.75rem)",
          background:
            "linear-gradient(90deg, var(--d-navy, #0b1c30), var(--d-navy-mid, #213145))",
          color: "var(--d-on-primary, #ffffff)",
          display: "flex",
          flexDirection: "column",
          gap: "var(--d-space-sm)",
          marginBottom: "var(--d-space-lg)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "0.375rem", flexWrap: "wrap" }}>
          <Badge tone="periwinkle">{fixture.squadName ?? "Squad"}</Badge>
          <Badge tone={hasScores ? "mint" : "neutral"}>
            {STATUS_LABEL[fixture.fixtureStatus] ?? fixture.fixtureStatus}
          </Badge>
          <span style={{ fontSize: "var(--d-font-label-md, 0.75rem)", opacity: 0.85 }}>
            {squadIsHome ? "Home match" : "Away match"}
            {fixture.seasonName ? ` · ${fixture.seasonName}` : ""}
          </span>
        </div>
        <h1
          style={{
            margin: 0,
            fontSize: "var(--d-font-headline-lg, 2rem)",
            lineHeight: 1.25,
          }}
        >
          {fixture.homeTeamName ?? "Team TBD"} vs {fixture.awayTeamName ?? "Opponent TBD"}
        </h1>
        {hasScores && (
          <p style={{ margin: 0, fontSize: "1.25rem", fontWeight: 700 }}>
            {fixture.homeScore} – {fixture.awayScore}
            {outcome && (
              <span
                style={{
                  marginLeft: "var(--d-space-sm)",
                  fontSize: "var(--d-font-label-md, 0.75rem)",
                  fontWeight: 700,
                  letterSpacing: "0.06em",
                  padding: "0.125rem 0.5rem",
                  borderRadius: "var(--d-radius, 0.25rem)",
                  background:
                    outcome === "W"
                      ? "var(--d-mint-bg, #d3f5e9)"
                      : outcome === "L"
                        ? "var(--d-rose-bg, #ffdad6)"
                        : "var(--d-surface-variant, #d3e4fe)",
                  color:
                    outcome === "W"
                      ? "var(--d-mint-fg, #005140)"
                      : outcome === "L"
                        ? "var(--d-rose-fg, #93000a)"
                        : "var(--d-on-surface-variant, #45474c)",
                }}
              >
                {outcome === "W" ? "WIN" : outcome === "L" ? "LOSS" : "DRAW"}
              </span>
            )}
          </p>
        )}
        <p style={{ margin: 0, fontSize: "var(--d-font-body-sm, 0.875rem)", opacity: 0.9 }}>
          {fixture.scheduledAt ? formatDate(fixture.scheduledAt) : "Kick-off time to be confirmed"}
          {fixture.completedAt ? ` · Completed ${formatDate(fixture.completedAt)}` : ""}
        </p>
      </header>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 22rem), 1fr))",
          gap: "var(--d-space-lg)",
        }}
      >
        {/* Venue — real venues columns */}
        {scorecard && (
          <div style={{ gridColumn: "1 / -1" }}>
            <CricketMatchView match={{
              home: fixture.homeTeamName ?? "Home team", away: fixture.awayTeamName ?? "Away team",
              homeScore: fixture.homeScore, awayScore: fixture.awayScore,
              status: fixture.fixtureStatus, summary: fixture.resultSummary, scheduledAt: fixture.scheduledAt,
              timezone: null, venueName: fixture.venueName,
            }} scorecard={scorecard} />
          </div>
        )}
        <Card>
          <div style={{ padding: "var(--d-space-lg)" }}>
            <h2
              style={{
                margin: "0 0 var(--d-space-md)",
                fontSize: "var(--d-font-headline-md, 1.5rem)",
                display: "flex",
                alignItems: "center",
                gap: "0.375rem",
              }}
            >
              <MapPin size={18} aria-hidden="true" />
              Venue
            </h2>
            {fixture.venueName ? (
              <div style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
                <strong>{fixture.venueName}</strong>
                <span
                  style={{
                    fontSize: "var(--d-font-body-sm, 0.875rem)",
                    color: "var(--d-on-surface-variant, #45474c)",
                  }}
                >
                  {fixture.venueAddress ?? "Address on file: not set"}
                  {fixture.venueCapacity != null ? ` · Capacity ${fixture.venueCapacity}` : ""}
                </span>
              </div>
            ) : (
              <EmptyState
                title="Venue not assigned"
                description="No venue is linked to this fixture yet. Your club administrator assigns it under Fixtures."
              />
            )}
          </div>
        </Card>

        {/* Match summary for results recorded before scorecards. */}
        {!scorecard && <Card>
          <div style={{ padding: "var(--d-space-lg)" }}>
            <h2 style={{ margin: "0 0 var(--d-space-md)", fontSize: "var(--d-font-headline-md, 1.5rem)" }}>
              Result summary
            </h2>
            {fixture.resultSummary ? (
              <p style={{ margin: 0, fontSize: "var(--d-font-body-sm, 0.875rem)" }}>
                {fixture.resultSummary}
              </p>
            ) : (
              <EmptyState
                title="No result summary recorded"
                description="The match report text your club writes after each fixture will appear here once entered."
              />
            )}
          </div>
        </Card>}

        <Card>
          <h2>{fixture.squadName ? `${fixture.squadName} availability` : "Squad availability"}</h2>
          {availability.length ? (
            <dl className="tb-kv">
              {availability.map((player) => (
                <div className="tb-row" key={player.userId}>
                  <dt>{player.name}</dt>
                  <dd>{availabilityLabels[player.response]}</dd>
                </div>
              ))}
            </dl>
          ) : <EmptyState title="No players assigned" description="Add players to the squad to collect their responses." />}
        </Card>

        {/* Design's matchday panels — no backing schema yet */}
        {scope && (
          <FixtureLineup
            clubId={scope.clubId}
            fixtureId={fixtureId}
            teamId={scope.teamId}
            players={[...availability]}
            initial={lineup}
            open={selectionOpen}
          />
        )}
        {panel(
          "Match officials not tracked yet",
          "Umpires, scorers and team contacts are recorded by the club per fixture once that workflow exists.",
        )}
        {panel(
          "Weather & pitch report not tracked yet",
          "Forecast and pitch conditions are outside the schema today — shown as a gap rather than a guess.",
        )}
        {panel(
          "Equipment logistics not tracked yet",
          "Kit allocation and equipment staging for away matches will connect to inventory data when available.",
        )}
      </div>

      {/* Guardrail callout */}
      <div
        style={{
          marginTop: "var(--d-space-lg)",
          padding: "var(--d-space-md)",
          borderRadius: "var(--d-radius-xl, 0.75rem)",
          background: "var(--d-surface-low)",
          display: "flex",
          alignItems: "flex-start",
          gap: "var(--d-space-md)",
        }}
      >
        <ShieldCheck size={22} aria-hidden="true" style={{ flexShrink: 0, marginTop: "0.125rem" }} />
        <div style={{ display: "flex", flexDirection: "column", gap: "0.125rem" }}>
          <strong style={{ fontSize: "var(--d-font-label-md, 0.75rem)" }}>
            Scoped to your squads
          </strong>
          <p
            style={{
              margin: 0,
              fontSize: "var(--d-font-body-sm, 0.875rem)",
              color: "var(--d-on-surface-variant, #45474c)",
            }}
          >
            This fixture is visible because one of its teams is a squad assigned to you. Fixture
            access is checked server-side on every request.
          </p>
        </div>
      </div>
    </div>
  );
}