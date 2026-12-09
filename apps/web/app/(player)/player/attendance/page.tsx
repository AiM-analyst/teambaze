import { Alert, Badge, Card, EmptyState } from "@teambaze/ui";
import { getDb, getPlayerAttendanceHistory } from "@teambaze/database";
import { CalendarDays } from "lucide-react";
import { getPlayerPortal } from "../../../../lib/player-portal";
import { formatDate } from "../../../../lib/club-workspace-format";

/**
 * Player Attendance History — My Attendance & Conditioning screen.
 *
 * Every number is the player's OWN attendance_records row: rate, counts,
 * consecutive run, and the ledger itself.
 *
 * HONESTY RULE: attendance tiers, physio/medical status and RPE load have
 * no backing tables — the page says so instead of showing placeholders.
 */
export const dynamic = "force-dynamic";

const STATUS_TONE: Record<string, "mint" | "warning" | "danger" | "slate"> = {
  present: "mint",
  late: "warning",
  absent: "danger",
  excused: "slate",
};

function statusLabel(status: string): string {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

export default async function PlayerAttendancePage() {
  const portal = await getPlayerPortal();
  if (!portal) {
    return (
      <div className="tb-page">
        <Alert tone="warning" title="Player Portal not available">
          You need an active club membership to view your attendance.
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
          You need an active club membership to view your attendance.
        </Alert>
      </div>
    );
  }

  let history;
  try {
    history = await getPlayerAttendanceHistory(getDb(), club.id, workspace.user.id);
  } catch {
    return (
      <div className="tb-page">
        <Alert tone="danger" title="Attendance unavailable">
          We couldn&apos;t load your attendance. Reload to try again; if it
          keeps happening, contact your club administrator.
        </Alert>
      </div>
    );
  }

  const { summary, entries, streak } = history;
  const rate = summary.attendedRate;

  return (
    <div className="tb-page">
      <header className="tb-page__head">
        <div>
          <h1>My Attendance</h1>
          <p>{club.name}</p>
        </div>
        <CalendarDays size={20} aria-hidden="true" />
      </header>

      {/* ---- Summary ---- */}
      <div className="tb-split">
        <Card>
          <div className="tb-cardhead">
            <div>
              <h2>Season attendance</h2>
              <p className="tb-dash-caption">Across every marked session</p>
            </div>
          </div>
          {rate != null ? (
            <>
              <p style={{ fontSize: "2rem", fontWeight: 700, margin: 0 }}>{rate}%</p>
              <p className="tb-dash-caption">
                {summary.present + summary.late} of {summary.total} sessions attended
              </p>
            </>
          ) : (
            <EmptyState
              title="Nothing marked yet"
              description="Your attendance rate appears once your coach marks sessions."
            />
          )}
        </Card>
        <Card>
          <div className="tb-cardhead">
            <div>
              <h2>Marks</h2>
              <p className="tb-dash-caption">Current run and totals</p>
            </div>
          </div>
          <dl className="tb-kv">
            <dt>Current streak</dt>
            <dd>{streak} session{streak === 1 ? "" : "s"}</dd>
            <dt>Present</dt>
            <dd>{summary.present}</dd>
            <dt>Late</dt>
            <dd>{summary.late}</dd>
            <dt>Excused</dt>
            <dd>{summary.excused}</dd>
            <dt>Absent</dt>
            <dd>{summary.absent}</dd>
          </dl>
        </Card>
      </div>

      <Alert tone="info" title="Conditioning not tracked yet">
        Attendance tiers, physio clearance and RPE load index have no data
        source in the club system yet — only the attendance ledger below is
        real.
      </Alert>

      {/* ---- Ledger ---- */}
      <Card>
        <div className="tb-cardhead">
          <div>
            <h2>Attendance Ledger</h2>
            <p className="tb-dash-caption">
              {entries.length} most recent {entries.length === 1 ? "mark" : "marks"}
            </p>
          </div>
        </div>
        {entries.length ? (
          <div className="tb-stack">
            {entries.map((entry) => (
              <div
                key={entry.recordId}
                className="tb-row"
                style={{ justifyContent: "space-between", gap: "var(--d-space-sm)", flexWrap: "wrap" }}
              >
                <div>
                  <strong>{entry.title}</strong>
                  <p className="tb-dash-caption">
                    {formatDate(entry.startsAt, {
                      weekday: "short",
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                    {entry.venueName ? ` · ${entry.venueName}` : ""}
                    {entry.teamName ? ` · ${entry.teamName}` : ""}
                    {entry.notes ? ` — ${entry.notes}` : ""}
                  </p>
                </div>
                <Badge tone={STATUS_TONE[entry.status] ?? "slate"}>
                  {statusLabel(entry.status)}
                </Badge>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            title="No attendance recorded yet"
            description="Once your coach marks training sessions, your marks appear here."
          />
        )}
      </Card>
    </div>
  );
}