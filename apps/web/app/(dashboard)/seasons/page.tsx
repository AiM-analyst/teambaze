import { Alert, Badge, Card, EmptyState } from "@teambaze/ui";
import { asc, eq } from "drizzle-orm";
import { getDb, seasons } from "@teambaze/database";
import { getWorkspace } from "../../../lib/club-workspace";
import { formatDate } from "../../../lib/club-workspace-format";
import { CalendarCheck, CalendarDays, CalendarClock, Repeat } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function SeasonsPage() {
  const workspace = await getWorkspace();
  if (!workspace?.club) {
    return (
      <div className="tb-page">
        <Alert tone="warning" title="No active club">
          You need an active club membership.
        </Alert>
      </div>
    );
  }

  const rows = await getDb()
    .select()
    .from(seasons)
    .where(eq(seasons.clubId, workspace.club.id))
    .orderBy(asc(seasons.name));

  const now = new Date();
  const active = rows.filter((s) => s.status === "active").length;
  const upcoming = rows.filter((s) => s.status === "upcoming").length;
  const completed = rows.filter((s) => s.status === "completed").length;

  return (
    <div className="tb-page">
      <div className="tb-page__head">
        <div>
          <div className="tb-row" style={{ gap: "var(--d-space-sm)" }}>
            <h1>Seasons</h1>
            <Badge tone="mint">Live data</Badge>
          </div>
          <p>Live seasons recorded for {workspace.club.name}.</p>
        </div>
        <div className="tb-dash-toolbar">
          <span className="tb-dash-select" aria-label="Current period">
            <CalendarDays size={20} aria-hidden="true" />
            {now.toLocaleDateString("en-GB", {
              day: "numeric",
              month: "short",
              year: "numeric",
            })}
          </span>
          <span className="tb-dash-select" aria-label="Seasons recorded">
            <Repeat size={20} aria-hidden="true" />
            {rows.length} season{rows.length === 1 ? "" : "s"}
          </span>
        </div>
      </div>

      <section className="tb-kpis" aria-label="Season totals">
        <div className="tb-stat">
          <div className="tb-row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
            <div>
              <span className="tb-stat__label">Total Seasons</span>
              <div className="tb-stat__value">{rows.length}</div>
            </div>
            <span className="tb-dash-kpiicon" aria-hidden="true">
              <Repeat size={20} />
            </span>
          </div>
          <p className="tb-stat__sub">Recorded for this club</p>
        </div>
        <div className="tb-stat">
          <div className="tb-row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
            <div>
              <span className="tb-stat__label">Active</span>
              <div className="tb-stat__value">{active}</div>
            </div>
            <span className="tb-dash-kpiicon" aria-hidden="true">
              <CalendarCheck size={20} />
            </span>
          </div>
          <p className="tb-stat__sub">Currently running</p>
        </div>
        <div className="tb-stat">
          <div className="tb-row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
            <div>
              <span className="tb-stat__label">Upcoming</span>
              <div className="tb-stat__value">{upcoming}</div>
            </div>
            <span className="tb-dash-kpiicon" aria-hidden="true">
              <CalendarClock size={20} />
            </span>
          </div>
          <p className="tb-stat__sub">{completed} completed</p>
        </div>
      </section>

      <Card>
        <div className="tb-cardhead">
          <div>
            <h2>Season records</h2>
            <p className="tb-dash-caption">Every season saved for this club</p>
          </div>
          <Badge tone="slate">{rows.length} recorded</Badge>
        </div>
        {rows.length === 0 ? (
          <EmptyState
            title="No seasons recorded"
            description="Seasons saved for this club will appear here."
          />
        ) : (
          <ul className="tb-list">
            {rows.map((season) => (
              <li key={season.id} className="tb-dash-row">
                <div className="tb-dash-row__main">
                  <div className="tb-dash-datepill" aria-hidden="true">
                    <span className="tb-dash-datepill__dow">
                      {season.startDate
                        ? season.startDate.toLocaleDateString("en-GB", { weekday: "short" })
                        : "—"}
                    </span>
                    <span className="tb-dash-datepill__day">
                      {season.startDate ? season.startDate.getDate() : "?"}
                    </span>
                    <span className="tb-dash-datepill__mon">
                      {season.startDate
                        ? season.startDate.toLocaleDateString("en-GB", { month: "short" })
                        : ""}
                    </span>
                  </div>
                  <div className="tb-dash-row__body">
                    <p className="tb-dash-row__title">{season.name}</p>
                    <p className="tb-dash-row__sub">
                      <CalendarDays size={16} aria-hidden="true" />
                      {season.startDate ? formatDate(season.startDate) : "Start not set"}
                      {" – "}
                      {season.endDate ? formatDate(season.endDate) : "End not set"}
                    </p>
                  </div>
                </div>
                <div className="tb-dash-row__side">
                  <Badge
                    tone={
                      season.status === "active"
                        ? "mint"
                        : season.status === "completed"
                          ? "slate"
                          : "warning"
                    }
                  >
                    {season.status}
                  </Badge>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
