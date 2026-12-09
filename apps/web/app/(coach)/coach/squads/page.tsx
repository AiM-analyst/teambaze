import { Alert, Badge, Card, EmptyState } from "@teambaze/ui";
import {
  getCoachDashboard,
  getDb,
  type CoachFixture,
  type CoachSquad,
} from "@teambaze/database";
import { ArrowRight, CalendarDays, Info } from "lucide-react";
import { getCoachWorkspace } from "../../../../lib/coach-workspace";
import { formatCount, formatDate } from "../../../../lib/club-workspace-format";

/**
 * My Squads — Coach Flow screen 2 (design: TeamBaze/coach-flow-3-my-squads.html).
 *
 * One card per assigned squad: identity header, readiness snapshot, form and
 * attendance strip, then actions scoped to this coach.
 *
 * HONESTY RULE: the design shows fit/doubtful/resting counts, captain, cup
 * form badges and competition names. No availability/fitness, standings or
 * notice tables exist yet in the schema, so each of those renders an honest
 * "not tracked yet" state instead of a number. Squad size, next fixture,
 * recent results and attendance come from real rows only.
 */
export const dynamic = "force-dynamic";

interface SquadView {
  squad: CoachSquad;
  nextFixture: CoachFixture | null;
  results: CoachFixture[];
  attendanceRate: number | null;
  attendanceSessions: number;
}

function opponentLabel(fixture: CoachFixture, squadId: string): string {
  return squadId === fixture.homeTeamId
    ? fixture.awayTeamName ?? "Opponent TBD"
    : fixture.homeTeamName ?? "Opponent TBD";
}

function resultLetter(
  fixture: CoachFixture,
  squadId: string,
): { letter: "W" | "D" | "L"; tone: "mint" | "slate" | "rose" } | null {
  if (fixture.homeScore == null || fixture.awayScore == null) return null;
  const home = Number(fixture.homeScore);
  const away = Number(fixture.awayScore);
  if (!Number.isFinite(home) || !Number.isFinite(away)) return null;
  const squadIsHome = fixture.homeTeamId === squadId;
  const scored = squadIsHome ? home : away;
  const conceded = squadIsHome ? away : home;
  if (scored > conceded) return { letter: "W", tone: "mint" };
  if (scored < conceded) return { letter: "L", tone: "rose" };
  return { letter: "D", tone: "slate" };
}

export default async function MySquadsPage() {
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
        <Alert tone="danger" title="Squads unavailable">
          We couldn&apos;t load your squads. Reload to try again; if it keeps happening,
          contact your club administrator.
        </Alert>
      </div>
    );
  }

  // Next fixture + last five results + attendance roll-up per squad. These are
  // derived from the dashboard query set already fetched above; no N+1 here.
  const views: SquadView[] = data.squads.map((squad) => {
    const nextFixture =
      data.upcomingFixtures.find((f) => f.squadId === squad.teamId) ?? null;
    const results = data.recentResults
      .filter((f) => f.squadId === squad.teamId)
      .slice(0, 5);
    const rolls = data.attendance.filter((a) => a.teamId === squad.teamId);
    // Rate across sessions that actually have marks; null when none do.
    const marked = rolls.filter((r) => r.total > 0);
    const attendanceRate = marked.length
      ? Math.round(
          (marked.reduce((sum, r) => sum + (r.attendanceRate ?? 0), 0) /
            marked.length) *
            10,
        ) / 10
      : null;
    return {
      squad,
      nextFixture,
      results,
      attendanceRate,
      attendanceSessions: rolls.length,
    };
  });

  return (
    <div className="tb-page">
      <header className="tb-page__head">
        <div>
          <h1>My Squads</h1>
          <p>
            {formatCount(views.length)}{" "}
            {views.length === 1 ? "squad" : "squads"} assigned to you at {club.name}.
            Select a squad to manage its roster, selection and training.
          </p>
        </div>
      </header>

      {views.length === 0 ? (
        <Card>
          <EmptyState
            title="No squads assigned"
            description="Squad assignments are made by your club administrator in Members & Roles. Once you're assigned, your squads appear here."
          />
        </Card>
      ) : (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 26rem), 1fr))",
            gap: "var(--d-space-lg)",
          }}
        >
          {views.map(({ squad, nextFixture, results, attendanceRate, attendanceSessions }) => {
            const form = results
              .map((r) => resultLetter(r, squad.teamId))
              .filter((v): v is NonNullable<typeof v> => Boolean(v));
            return (
              <Card key={squad.teamId}>
                {/* Identity header */}
                <div
                  style={{
                    padding: "var(--d-space-lg)",
                    background:
                      "linear-gradient(90deg, var(--d-navy, #0b1c30), var(--d-navy-mid, #213145))",
                    color: "var(--d-on-primary, #ffffff)",
                    display: "flex",
                    flexDirection: "column",
                    gap: "var(--d-space-sm)",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "var(--d-space-sm)",
                    }}
                  >
                    <Badge tone="periwinkle">
                      {squad.ageGroup ? `Age group ${squad.ageGroup}` : "Senior squad"}
                    </Badge>
                    <span
                      style={{
                        fontSize: "var(--d-font-label-md, 0.75rem)",
                        fontWeight: 700,
                        letterSpacing: "0.02em",
                      }}
                    >
                      {formatCount(squad.playerCount)}{" "}
                      {squad.playerCount === 1 ? "player" : "players"}
                    </span>
                  </div>
                  <h2
                    style={{
                      margin: 0,
                      fontSize: "var(--d-font-headline-md, 1.5rem)",
                      lineHeight: 1.3,
                    }}
                  >
                    {squad.name}
                  </h2>
                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      gap: "var(--d-space-md)",
                      fontSize: "var(--d-font-body-sm, 0.875rem)",
                      opacity: 0.9,
                    }}
                  >
                    <span>
                      Next:{" "}
                      {nextFixture
                        ? `${opponentLabel(nextFixture, squad.teamId)}${
                            nextFixture.scheduledAt
                              ? ` (${formatDate(nextFixture.scheduledAt, {
                                  weekday: "short",
                                  day: "numeric",
                                  month: "short",
                                })})`
                              : ""
                          }`
                        : "no fixture scheduled"}
                    </span>
                  </div>
                </div>

                <div
                  style={{
                    padding: "var(--d-space-lg)",
                    display: "flex",
                    flexDirection: "column",
                    gap: "var(--d-space-md)",
                  }}
                >
                  {/* Readiness snapshot — availability tracking has no table yet. */}
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(3, 1fr)",
                      gap: "var(--d-space-sm)",
                    }}
                  >
                    {[
                      { label: "Roster", value: formatCount(squad.playerCount), tracked: true },
                      { label: "Fit status", value: null, tracked: false },
                      { label: "Coaching staff", value: formatCount(squad.coachCount), tracked: true },
                    ].map((cell) => (
                      <div
                        key={cell.label}
                        style={{
                          padding: "var(--d-space-sm)",
                          borderRadius: "var(--d-radius-lg)",
                          background: "var(--d-surface-low)",
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                          gap: "0.125rem",
                          textAlign: "center",
                        }}
                      >
                        <span style={{ fontSize: "1.25rem", fontWeight: 700 }}>
                          {cell.tracked ? cell.value : "—"}
                        </span>
                        <span
                          style={{
                            fontSize: "0.6875rem",
                            fontWeight: 700,
                            letterSpacing: "0.04em",
                            textTransform: "uppercase",
                            color: "var(--d-on-surface-variant, #45474c)",
                          }}
                        >
                          {cell.label}
                        </span>
                        {!cell.tracked && (
                          <span style={{ fontSize: "0.625rem", color: "var(--d-on-surface-variant, #45474c)" }}>
                            not tracked yet
                          </span>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Form + attendance strip */}
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "var(--d-space-sm)",
                      flexWrap: "wrap",
                      padding: "var(--d-space-sm)",
                      borderRadius: "var(--d-radius-lg)",
                      background: "var(--d-surface-low)",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: "0.375rem" }}>
                      <span
                        style={{
                          fontSize: "0.6875rem",
                          fontWeight: 700,
                          letterSpacing: "0.04em",
                          textTransform: "uppercase",
                          marginRight: "0.25rem",
                          color: "var(--d-on-surface-variant, #45474c)",
                        }}
                      >
                        Form
                      </span>
                      {form.length > 0 ? (
                        form.map((entry, i) => (
                          <span
                            key={`${entry.letter}-${i}`}
                            title={`Result ${entry.letter}`}
                            style={{
                              width: "1.25rem",
                              height: "1.25rem",
                              borderRadius: "var(--d-radius, 0.25rem)",
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                              fontSize: "0.625rem",
                              fontWeight: 700,
                              background:
                                entry.tone === "mint"
                                  ? "var(--d-mint-bg, #d3f5e9)"
                                  : entry.tone === "rose"
                                    ? "var(--d-rose-bg, #ffdad6)"
                                    : "var(--d-surface-variant, #d3e4fe)",
                              color:
                                entry.tone === "mint"
                                  ? "var(--d-mint-fg, #005140)"
                                  : entry.tone === "rose"
                                    ? "var(--d-rose-fg, #93000a)"
                                    : "var(--d-on-surface-variant, #45474c)",
                            }}
                          >
                            {entry.letter}
                          </span>
                        ))
                      ) : (
                        <span style={{ fontSize: "var(--d-font-body-sm, 0.875rem)", color: "var(--d-on-surface-variant, #45474c)" }}>
                          no completed matches recorded
                        </span>
                      )}
                    </div>
                    <span
                      style={{
                        fontSize: "0.6875rem",
                        fontWeight: 700,
                        letterSpacing: "0.04em",
                        color: "var(--d-on-surface-variant, #45474c)",
                      }}
                    >
                      {attendanceRate != null
                        ? `${attendanceRate}% attendance over ${attendanceSessions} session${attendanceSessions === 1 ? "" : "s"}`
                        : "attendance not marked yet"}
                    </span>
                  </div>

                  {/* Actions */}
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      paddingTop: "var(--d-space-xs, 0.25rem)",
                    }}
                  >
                    <a
                      className="tb-link"
                      href={`/coach/squads/${squad.teamId}`}
                      style={{ display: "inline-flex", alignItems: "center", gap: "0.375rem", fontWeight: 600 }}
                    >
                      Open Squad Details
                      <ArrowRight size={16} aria-hidden="true" />
                    </a>
                    {nextFixture?.scheduledAt && (
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "0.375rem",
                          fontSize: "var(--d-font-label-md, 0.75rem)",
                          color: "var(--d-on-surface-variant, #45474c)",
                        }}
                      >
                        <CalendarDays size={14} aria-hidden="true" />
                        {formatDate(nextFixture.scheduledAt)}
                      </span>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Assignment note (from the design) */}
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
        <Info size={22} aria-hidden="true" style={{ flexShrink: 0, marginTop: "0.125rem" }} />
        <div style={{ display: "flex", flexDirection: "column", gap: "0.125rem" }}>
          <strong style={{ fontSize: "var(--d-font-label-md, 0.75rem)" }}>
            Squad assignments come from the club, not the coach workspace
          </strong>
          <p style={{ margin: 0, fontSize: "var(--d-font-body-sm, 0.875rem)", color: "var(--d-on-surface-variant, #45474c)" }}>
            A Club Admin assigns coaches to squads in Members &amp; Roles. Coaches see only
            the squads they are assigned to, scoped server-side to this club. To change
            assignments, contact the club administrator.
          </p>
        </div>
      </div>
    </div>
  );
}