import { Alert, Badge, Card, EmptyState } from "@teambaze/ui";
import { getDb, listCoachAttendance } from "@teambaze/database";
import { CalendarClock, ClipboardCheck, Users } from "lucide-react";
import { getCoachWorkspace } from "../../../../lib/coach-workspace";
import { formatDate } from "../../../../lib/club-workspace-format";

/**
 * Attendance Management — Coach Flow screen (design supplied by the user:
 * roll-call table with status buttons, arrival times and conditioning notes).
 *
 * The interactive write path (Mark All Present / Save & Finalize) needs form
 * actions and mutations, which land with the training-session creation work.
 * This screen reads the real data that exists today: completed sessions for
 * the coach's squads with their recorded marks, counts and rates. Status
 * buttons, clock-in times, SMS dispatch and the 30-day trend graph are
 * honest "not tracked yet" states until those tables exist.
 *
 * ACCESS: getCoachWorkspace(); session lists are scoped by clubId + userId.
 */
export const dynamic = "force-dynamic";

export default async function AttendancePage() {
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
          You need an active club membership to view attendance.
        </Alert>
      </div>
    );
  }

  let rolls;
  try {
    rolls = await listCoachAttendance(getDb(), club.id, workspace.user.id, 10);
  } catch {
    return (
      <div className="tb-page">
        <Alert tone="danger" title="Attendance unavailable">
          We couldn&apos;t load attendance records. Reload to try again; if it keeps happening,
          contact your club administrator.
        </Alert>
      </div>
    );
  }

  const squadOptions = coach.squads;

  return (
    <div className="tb-page">
      <header className="tb-page__head">
        <div>
          <h1>Attendance &amp; Participation</h1>
          <p>
            Roll history for your squads at {club.name}. Live roll-call marking arrives with the
            training-session workflow; completed sessions and their recorded marks show here now.
          </p>
        </div>
      </header>

      {/* Squad list — real assigned squads */}
      {squadOptions.length > 0 && (
        <div
          style={{
            display: "flex",
            gap: "var(--d-space-sm)",
            flexWrap: "wrap",
            marginBottom: "var(--d-space-lg)",
          }}
        >
          {squadOptions.map((squad) => (
            <Badge key={squad.teamId} tone="periwinkle">
              {squad.name} · {squad.playerCount} {squad.playerCount === 1 ? "player" : "players"}
            </Badge>
          ))}
        </div>
      )}

      {/* Recent rolls — real marks only */}
      <Card>
        <div
          style={{
            padding: "var(--d-space-lg)",
            display: "flex",
            alignItems: "center",
            gap: "var(--d-space-sm)",
          }}
        >
          <ClipboardCheck size={18} aria-hidden="true" />
          <h2 style={{ margin: 0, fontSize: "var(--d-font-headline-md, 1.5rem)" }}>
            Session rolls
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
          {rolls.length === 0 ? (
            <EmptyState
              title="No completed sessions with rolls yet"
              description="When training sessions are completed and attendance is marked, each roll appears here with present, late, excused and absent counts."
            />
          ) : (
            rolls.map((roll) => (
              <div
                key={roll.sessionId}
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
                  {roll.teamName && (
                    <span
                      style={{
                        fontSize: "0.625rem",
                        fontWeight: 700,
                        letterSpacing: "0.06em",
                        textTransform: "uppercase",
                        color: "var(--d-on-surface-variant, #45474c)",
                      }}
                    >
                      {roll.teamName}
                    </span>
                  )}
                  <strong style={{ fontSize: "var(--d-font-title-md, 1rem)" }}>{roll.title}</strong>
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "0.25rem",
                      fontSize: "var(--d-font-body-sm, 0.875rem)",
                      color: "var(--d-on-surface-variant, #45474c)",
                    }}
                  >
                    <CalendarClock size={13} aria-hidden="true" />
                    {formatDate(roll.startsAt)}
                  </span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "var(--d-space-md)" }}>
                  {roll.total === 0 ? (
                    <span
                      style={{
                        fontSize: "var(--d-font-label-md, 0.75rem)",
                        fontWeight: 700,
                        letterSpacing: "0.04em",
                        textTransform: "uppercase",
                        color: "var(--d-on-surface-variant, #45474c)",
                      }}
                    >
                      Not marked
                    </span>
                  ) : (
                    <span style={{ display: "flex", alignItems: "center", gap: "0.375rem", flexWrap: "wrap" }}>
                      <Badge tone="mint">{roll.present} present</Badge>
                      {roll.late > 0 && <Badge tone="neutral">{roll.late} late</Badge>}
                      {roll.excused > 0 && <Badge tone="slate">{roll.excused} excused</Badge>}
                      {roll.absent > 0 && <Badge tone="danger">{roll.absent} absent</Badge>}
                      {roll.attendanceRate != null && (
                        <span style={{ fontSize: "1.125rem", fontWeight: 700 }}>
                          {roll.attendanceRate}%
                        </span>
                      )}
                    </span>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </Card>

      {/* Design's panels — honest gaps until those schemas exist */}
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
            title="Live roll-call marking not wired yet"
            description="Present / Late / Excused / Absent buttons, Mark All Present and Save & Finalize arrive with the training-session creation workflow. Nothing is recorded from this page yet."
            action={<Users size={16} aria-hidden="true" />}
          />
        </Card>
        <Card>
          <EmptyState
            title="Clock-in times and notes not tracked yet"
            description="Arrival timestamps and per-player conditioning notes have no table yet; the roll stores status marks only, so no time column is invented here."
          />
        </Card>
        <Card>
          <EmptyState
            title="30-day attendance trend not tracked yet"
            description="The trend line needs enough historical rolls; it switches on automatically once several completed sessions carry marks."
          />
        </Card>
      </div>
    </div>
  );
}