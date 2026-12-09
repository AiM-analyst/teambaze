import { Alert, Badge, Card, EmptyState } from "@teambaze/ui";
import { getCoachReports, getDb } from "@teambaze/database";
import { BarChart3, FileText, ShieldCheck, Trophy, Users } from "lucide-react";
import { getCoachWorkspace } from "../../../../lib/coach-workspace";

/**
 * Team Reports — Coach Flow screen (design supplied by the user: KPI cards,
 * results trajectory chart, wicket donut, dossier table).
 *
 * Renders real aggregates only: win/draw/loss across completed fixtures of
 * the coach's squads and per-player attendance from recorded marks. Batting
 * averages, bowling strike rates, run-rate charts, wicket splits and PDF
 * dossier exports have no backing schema, so those panels are honest
 * "not tracked yet" states — they light up when the stats tables land.
 *
 * ACCESS: getCoachWorkspace(); all queries scoped by clubId + userId.
 */
export const dynamic = "force-dynamic";

export default async function TeamReportsPage() {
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
          You need an active club membership to view team reports.
        </Alert>
      </div>
    );
  }

  let report;
  try {
    report = await getCoachReports(getDb(), club.id, workspace.user.id);
  } catch {
    return (
      <div className="tb-page">
        <Alert tone="danger" title="Reports unavailable">
          We couldn&apos;t load your team reports. Reload to try again; if it keeps happening,
          contact your club administrator.
        </Alert>
      </div>
    );
  }

  const winRate = report.playedFixtures
    ? Math.round((report.wins / report.playedFixtures) * 1000) / 10
    : null;

  const kpi = (label: string, value: string, detail: string) => (
    <div
      style={{
        padding: "var(--d-space-lg)",
        borderRadius: "var(--d-radius-xl, 0.75rem)",
        background: "var(--d-surface-lowest, #ffffff)",
        boxShadow: "0 1px 8px rgba(0,0,0,0.04)",
        display: "flex",
        flexDirection: "column",
        gap: "var(--d-space-sm)",
      }}
    >
      <span
        style={{
          fontSize: "0.6875rem",
          letterSpacing: "0.04em",
          textTransform: "uppercase",
          color: "var(--d-on-surface-variant, #45474c)",
        }}
      >
        {label}
      </span>
      <strong style={{ fontSize: "var(--d-font-headline-lg, 2rem)", lineHeight: 1.2 }}>
        {value}
      </strong>
      <span style={{ fontSize: "var(--d-font-body-sm, 0.875rem)", color: "var(--d-on-surface-variant, #45474c)" }}>
        {detail}
      </span>
    </div>
  );

  const markedPlayers = report.players.filter((p) => p.marked > 0);

  return (
    <div className="tb-page">
      <header className="tb-page__head">
        <div>
          <h1>Team Reports &amp; Performance</h1>
          <p>
            Aggregates across your squads at {club.name}: real match outcomes and attendance
            records only. Analytics with no backing data show as gaps, never invented numbers.
          </p>
        </div>
      </header>

      {/* KPI cards — real aggregates */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 15rem), 1fr))",
          gap: "var(--d-space-lg)",
          marginBottom: "var(--d-space-lg)",
        }}
      >
        {kpi(
          "Win record",
          winRate != null ? `${winRate}%` : "No played matches",
          report.playedFixtures
            ? `${report.wins}W · ${report.draws}D · ${report.losses}L in ${report.playedFixtures} completed ${report.playedFixtures === 1 ? "fixture" : "fixtures"}`
            : "Completed fixtures with scores will roll up here automatically.",
        )}
        {kpi(
          "Attendance",
          report.attendanceRate != null ? `${report.attendanceRate}%` : "No marks yet",
          report.attendanceRate != null
            ? `${report.sessionsMarked} ${report.sessionsMarked === 1 ? "session" : "sessions"} marked across your squads`
            : "Attendance appears once completed sessions carry marks.",
        )}
        {kpi(
          "Squads",
          String(report.squads.length),
          report.squads.length
            ? report.squads.map((s) => `${s.name} (${s.playerCount})`).join(" · ")
            : "No squads assigned to you yet.",
        )}
        {kpi(
          "Batting & bowling stats",
          "Not tracked",
          "Batting average, strike rate and run-rate figures need the stats schema — shown as a gap, not a zero.",
        )}
      </div>

      {/* Results table — real fixture outcomes */}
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
            Recent match outcomes
          </h2>
        </div>
        <div style={{ padding: "0 var(--d-space-lg) var(--d-space-lg)" }}>
          {report.recentResults.length === 0 ? (
            <EmptyState
              title="No completed fixtures yet"
              description="When matches are played and scores recorded, each outcome appears here with W/D/L markers."
            />
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table
                style={{
                  width: "100%",
                  borderCollapse: "collapse",
                  fontSize: "var(--d-font-body-sm, 0.875rem)",
                }}
              >
                <thead>
                  <tr
                    style={{
                      textAlign: "left",
                      fontSize: "0.6875rem",
                      letterSpacing: "0.04em",
                      textTransform: "uppercase",
                      color: "var(--d-on-surface-variant, #45474c)",
                      borderBottom: "1px solid var(--d-outline-variant, #c6c6cc)",
                    }}
                  >
                    <th style={{ padding: "var(--d-space-sm) var(--d-space-lg)" }}>Fixture</th>
                    <th style={{ padding: "var(--d-space-sm)" }}>Squad</th>
                    <th style={{ padding: "var(--d-space-sm)" }}>Result</th>
                  </tr>
                </thead>
                <tbody>
                  {report.recentResults.map((fixture) => {
                    const home = Number(fixture.homeScore);
                    const away = Number(fixture.awayScore);
                    const scored = Number.isFinite(home) && Number.isFinite(away)
                      ? (fixture.squadId === fixture.homeTeamId ? home : away)
                      : null;
                    const conceded = Number.isFinite(home) && Number.isFinite(away)
                      ? (fixture.squadId === fixture.homeTeamId ? away : home)
                      : null;
                    const letter =
                      scored != null && conceded != null
                        ? scored > conceded
                          ? "W"
                          : scored < conceded
                            ? "L"
                            : "D"
                        : null;
                    return (
                      <tr
                        key={fixture.id}
                        style={{ borderBottom: "1px solid var(--d-surface-low, #eff4ff)" }}
                      >
                        <td style={{ padding: "var(--d-space-sm) var(--d-space-lg)" }}>
                          <a
                            className="tb-link"
                            href={`/coach/fixtures/${fixture.id}`}
                            style={{ fontWeight: 600 }}
                          >
                            {fixture.homeTeamName ?? "?"} vs {fixture.awayTeamName ?? "?"}
                          </a>
                        </td>
                        <td style={{ padding: "var(--d-space-sm)" }}>
                          {fixture.squadName ?? "—"}
                        </td>
                        <td style={{ padding: "var(--d-space-sm)" }}>
                          <span style={{ display: "inline-flex", alignItems: "center", gap: "0.375rem" }}>
                            {letter && (
                              <Badge tone={letter === "W" ? "mint" : letter === "L" ? "danger" : "neutral"}>
                                {letter}
                              </Badge>
                            )}
                            {fixture.homeScore != null && fixture.awayScore != null
                              ? `${fixture.homeScore}–${fixture.awayScore}`
                              : "No score"}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Card>

      {/* Per-player attendance — real marks */}
      <Card>
        <div
          style={{
            padding: "var(--d-space-lg)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "var(--d-space-sm)",
          }}
        >
          <h2
            style={{
              margin: 0,
              fontSize: "var(--d-font-headline-md, 1.5rem)",
              display: "flex",
              alignItems: "center",
              gap: "0.375rem",
            }}
          >
            <Users size={18} aria-hidden="true" />
            Attendance per player
          </h2>
        </div>
        <div style={{ padding: "0 var(--d-space-lg) var(--d-space-lg)" }}>
          {markedPlayers.length === 0 ? (
            <EmptyState
              title="No attendance marks recorded yet"
              description="Per-player attendance appears once completed training sessions carry marks. Rates are computed from real rows only — a player with no marks shows as unmarked, never 0%."
            />
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table
                style={{
                  width: "100%",
                  borderCollapse: "collapse",
                  fontSize: "var(--d-font-body-sm, 0.875rem)",
                }}
              >
                <thead>
                  <tr
                    style={{
                      textAlign: "left",
                      fontSize: "0.6875rem",
                      letterSpacing: "0.04em",
                      textTransform: "uppercase",
                      color: "var(--d-on-surface-variant, #45474c)",
                      borderBottom: "1px solid var(--d-outline-variant, #c6c6cc)",
                    }}
                  >
                    <th style={{ padding: "var(--d-space-sm) var(--d-space-lg)" }}>Player</th>
                    <th style={{ padding: "var(--d-space-sm)" }}>Marked</th>
                    <th style={{ padding: "var(--d-space-sm)" }}>Present</th>
                    <th style={{ padding: "var(--d-space-sm)" }}>Absent</th>
                    <th style={{ padding: "var(--d-space-sm)" }}>Miss rate</th>
                  </tr>
                </thead>
                <tbody>
                  {markedPlayers.map((player) => (
                    <tr
                      key={player.userId}
                      style={{ borderBottom: "1px solid var(--d-surface-low, #eff4ff)" }}
                    >
                      <td style={{ padding: "var(--d-space-sm) var(--d-space-lg)" }}>
                        {player.name}
                      </td>
                      <td style={{ padding: "var(--d-space-sm)" }}>{player.marked}</td>
                      <td style={{ padding: "var(--d-space-sm)" }}>{player.present}</td>
                      <td style={{ padding: "var(--d-space-sm)" }}>{player.absent}</td>
                      <td style={{ padding: "var(--d-space-sm)" }}>
                        {player.unexcusedRate != null ? `${player.unexcusedRate}%` : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Card>

      {/* Design's analytics panels — honest gaps */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 22rem), 1fr))",
          gap: "var(--d-space-lg)",
          marginTop: "var(--d-space-lg)",
        }}
      >
        <Card>
          <EmptyState
            title="Run-rate trajectory chart not tracked yet"
            description="The matchday scoring-velocity chart needs per-innings scoring data; it draws automatically once the stats schema exists."
            action={<BarChart3 size={16} aria-hidden="true" />}
          />
        </Card>
        <Card>
          <EmptyState
            title="Dismissal & wicket breakdown not tracked yet"
            description="Wicket distributions (pace vs spin) require ball-by-ball data the club has not connected."
          />
        </Card>
        <Card>
          <EmptyState
            title="Dossier exports not available yet"
            description="PDF executive reports and tactical dossiers arrive with the reports-generation workflow; nothing is exported from stale numbers."
            action={<FileText size={16} aria-hidden="true" />}
          />
        </Card>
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
            Financial and club-admin data stay out of coach reports
          </strong>
          <p
            style={{
              margin: 0,
              fontSize: "var(--d-font-body-sm, 0.875rem)",
              color: "var(--d-on-surface-variant, #45474c)",
            }}
          >
            Balance sheets, sponsorship ledgers and global administration settings are restricted
            to Club Admin and Finance roles.
          </p>
        </div>
      </div>
    </div>
  );
}