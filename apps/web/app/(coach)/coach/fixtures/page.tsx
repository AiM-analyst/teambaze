import { Alert, Badge, Card, EmptyState } from "@teambaze/ui";
import {
  getDb,
  listCoachFixtures,
  listCoachResults,
  type CoachFixture,
} from "@teambaze/database";
import { CalendarX2, MapPin, Trophy } from "lucide-react";
import { getCoachWorkspace } from "../../../../lib/coach-workspace";
import { formatDate } from "../../../../lib/club-workspace-format";

/**
 * Fixtures & Matchday — Coach Flow screen 4 (design: TeamBaze/coach-flow-4-fixtures.html).
 *
 * Upcoming fixtures and recent results across every assigned squad, plus the
 * design's matchday panels (readiness status, kit inventory, officials) rendered
 * as honest "not tracked yet" states where no schema exists.
 */
export const dynamic = "force-dynamic";

type Tone = "mint" | "slate" | "rose";

function outcome(fixture: CoachFixture): { letter: string; tone: Tone } | null {
  if (fixture.homeScore == null || fixture.awayScore == null) return null;
  const home = Number(fixture.homeScore);
  const away = Number(fixture.awayScore);
  if (!Number.isFinite(home) || !Number.isFinite(away)) return null;
  const squadIsHome = fixture.squadId === fixture.homeTeamId;
  const scored = squadIsHome ? home : away;
  const conceded = squadIsHome ? away : home;
  if (scored > conceded) return { letter: "W", tone: "mint" };
  if (scored < conceded) return { letter: "L", tone: "rose" };
  return { letter: "D", tone: "slate" };
}

const TONE_STYLE: Record<Tone, { background: string; color: string }> = {
  mint: { background: "var(--d-mint-bg, #d3f5e9)", color: "var(--d-mint-fg, #005140)" },
  slate: { background: "var(--d-surface-variant, #d3e4fe)", color: "var(--d-on-surface-variant, #45474c)" },
  rose: { background: "var(--d-rose-bg, #ffdad6)", color: "var(--d-rose-fg, #93000a)" },
};

function FixtureCard({ fixture, showResult }: { fixture: CoachFixture; showResult: boolean }) {
  const squadIsHome = fixture.squadId === fixture.homeTeamId;
  const opponent = squadIsHome ? fixture.awayTeamName : fixture.homeTeamName;
  const venue = fixture.squadId === fixture.homeTeamId ? "Home" : "Away";
  const result = showResult ? outcome(fixture) : null;

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "var(--d-space-md)",
        flexWrap: "wrap",
        padding: "var(--d-space-md)",
        borderRadius: "var(--d-radius-lg)",
        background: "var(--d-surface-low)",
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "0.125rem", minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: "0.375rem", flexWrap: "wrap" }}>
          <span
            style={{
              fontSize: "0.625rem",
              fontWeight: 700,
              letterSpacing: "0.06em",
              textTransform: "uppercase",
              color: "var(--d-on-surface-variant, #45474c)",
            }}
          >
            {venue}
          </span>
          {fixture.squadName && (
            <a
              className="tb-link"
              href={`/coach/fixtures/${fixture.id}`}
              style={{ fontWeight: 600 }}
            >
              <Badge tone="periwinkle">{fixture.squadName}</Badge>
            </a>
          )}
          {result && (
            <span
              title={`Result ${result.letter}`}
              style={{
                width: "1.25rem",
                height: "1.25rem",
                borderRadius: "var(--d-radius, 0.25rem)",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "0.625rem",
                fontWeight: 700,
                ...TONE_STYLE[result.tone],
              }}
            >
              {result.letter}
            </span>
          )}
        </div>
        <strong style={{ fontSize: "var(--d-font-title-md, 1rem)" }}>
          vs {opponent ?? "Opponent TBD"}
        </strong>
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "0.25rem",
            fontSize: "var(--d-font-body-sm, 0.875rem)",
            color: "var(--d-on-surface-variant, #45474c)",
          }}
        >
          <MapPin size={13} aria-hidden="true" />
          {fixture.venueName ?? "Venue to be confirmed"}
          {fixture.scheduledAt ? ` · ${formatDate(fixture.scheduledAt)}` : ""}
          {fixture.seasonName ? ` · ${fixture.seasonName}` : ""}
        </span>
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "var(--d-space-md)",
        }}
      >
        {showResult &&
          fixture.homeScore != null &&
          fixture.awayScore != null && (
            <span style={{ fontSize: "1.125rem", fontWeight: 700 }}>
              {fixture.homeTeamName ?? "?"} {fixture.homeScore} – {fixture.awayScore}{" "}
              {fixture.awayTeamName ?? "?"}
            </span>
          )}
        {!showResult && (
          <span
            style={{
              fontSize: "var(--d-font-label-md, 0.75rem)",
              fontWeight: 700,
              letterSpacing: "0.04em",
              textTransform: "uppercase",
              color: "var(--d-secondary, #006b56)",
            }}
          >
            Lineup not open yet
          </span>
        )}
      </div>
    </div>
  );
}

export default async function FixturesPage() {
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

  let upcoming: CoachFixture[];
  let results: CoachFixture[];
  try {
    [upcoming, results] = await Promise.all([
      listCoachFixtures(getDb(), club.id, workspace.user.id, { upcoming: true }),
      listCoachResults(getDb(), club.id, workspace.user.id),
    ]);
  } catch {
    return (
      <div className="tb-page">
        <Alert tone="danger" title="Fixtures unavailable">
          We couldn&apos;t load your fixtures. Reload to try again; if it keeps happening, contact
          your club administrator.
        </Alert>
      </div>
    );
  }

  const panel = (title: string, description: string) => (
    <div
      style={{
        padding: "var(--d-space-lg)",
        borderRadius: "var(--d-radius-xl, 0.75rem)",
        border: "1px dashed var(--d-outline-variant, #c6c6cc)",
        display: "flex",
        flexDirection: "column",
        gap: "0.25rem",
      }}
    >
      <strong style={{ fontSize: "var(--d-font-label-md, 0.75rem)", letterSpacing: "0.04em", textTransform: "uppercase", color: "var(--d-on-surface-variant, #45474c)" }}>
        {title}
      </strong>
      <p style={{ margin: 0, fontSize: "var(--d-font-body-sm, 0.875rem)", color: "var(--d-on-surface-variant, #45474c)" }}>
        {description}
      </p>
    </div>
  );

  return (
    <div className="tb-page">
      <header className="tb-page__head">
        <div>
          <h1>Fixtures &amp; Matchday</h1>
          <p>
            Every fixture involving your assigned squads at {club.name}: upcoming matches first,
            then completed results.
          </p>
        </div>
      </header>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 26rem), 1fr))",
          gap: "var(--d-space-lg)",
        }}
      >
        <Card>
          <div
            style={{
              padding: "var(--d-space-lg)",
              display: "flex",
              alignItems: "center",
              gap: "var(--d-space-sm)",
            }}
          >
            <Trophy size={18} aria-hidden="true" />
            <h2 style={{ margin: 0, fontSize: "var(--d-font-headline-md, 1.5rem)" }}>
              Upcoming Fixtures
            </h2>
          </div>
          <div
            style={{
              padding: "0 var(--d-space-lg) var(--d-space-lg)",
              display: "flex",
              flexDirection: "column",
              gap: "var(--d-space-sm)",
            }}
          >
            {upcoming.length === 0 ? (
              <EmptyState
                title="No upcoming fixtures"
                description="When your club schedules matches for your squads, they appear here automatically."
                action={<CalendarX2 size={16} aria-hidden="true" />}
              />
            ) : (
              upcoming.map((fixture) => (
                <FixtureCard key={fixture.id} fixture={fixture} showResult={false} />
              ))
            )}
          </div>
        </Card>

        <Card>
          <div
            style={{
              padding: "var(--d-space-lg)",
              display: "flex",
              alignItems: "center",
              gap: "var(--d-space-sm)",
            }}
          >
            <Trophy size={18} aria-hidden="true" />
            <h2 style={{ margin: 0, fontSize: "var(--d-font-headline-md, 1.5rem)" }}>
              Recent Results
            </h2>
          </div>
          <div
            style={{
              padding: "0 var(--d-space-lg) var(--d-space-lg)",
              display: "flex",
              flexDirection: "column",
              gap: "var(--d-space-sm)",
            }}
          >
            {results.length === 0 ? (
              <EmptyState
                title="No completed matches recorded"
                description="Scores appear here once a fixture is marked completed with a final score."
              />
            ) : (
              results.slice(0, 8).map((fixture) => (
                <FixtureCard key={fixture.id} fixture={fixture} showResult />
              ))
            )}
          </div>
        </Card>
      </div>

      {/* Design's matchday operations panels — no schema backing yet. */}
      <div
        style={{
          marginTop: "var(--d-space-lg)",
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 16rem), 1fr))",
          gap: "var(--d-space-md)",
        }}
      >
        {panel(
          "Match Readiness Status",
          "Availability, fitness and lineup marking have no schema yet. This ships with player availability tracking.",
        )}
        {panel(
          "Kit & Balls Inventory",
          "Equipment stock tracking is not built yet; kit counts would be invented otherwise.",
        )}
        {panel(
          "Match Officials",
          "Match official assignments arrive with the Fixture Details screen.",
        )}
      </div>
    </div>
  );
}