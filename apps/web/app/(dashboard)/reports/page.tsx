import { Alert, Badge, Card, EmptyState } from "@teambaze/ui";
import { getClubDashboardData, getDb } from "@teambaze/database";
import { getWorkspace } from "../../../lib/club-workspace";
import { formatCount } from "../../../lib/club-workspace-format";
import {
  CalendarDays,
  ClipboardCheck,
  Trophy,
  UserCheck,
  Users,
  Volleyball,
} from "lucide-react";

/**
 * Reports & Analytics — implemented from the supplied Stitch design.
 *
 * Every figure is derived from this club's live records. There is no saved
 * report store yet, so the "saved reports" panel is an honest empty state
 * rather than a list of invented documents.
 */
export const dynamic = "force-dynamic";

export default async function ReportsPage() {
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

  const data = await getClubDashboardData(getDb(), workspace.club.id);
  const s = data.summary;
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const activeShare = s.totalMembers > 0 ? Math.round((s.activeMembers / s.totalMembers) * 100) : 0;

  return (
    <div className="tb-page">
      <div className="tb-page__head">
        <div>
          <div className="tb-row" style={{ gap: "var(--d-space-sm)" }}>
            <h1>Reports &amp; Analytics</h1>
            <Badge tone="mint">Live Sync</Badge>
          </div>
          <p>
            Understand club performance, track operations, and make data-backed decisions for{" "}
            {workspace.club.name}.
          </p>
        </div>
        <div className="tb-dash-toolbar">
          <span className="tb-dash-select" aria-label="Season">
            <Trophy size={20} aria-hidden="true" />
            Current season
          </span>
          <span className="tb-dash-select" aria-label="Period">
            <CalendarDays size={20} aria-hidden="true" />
            {monthStart.toLocaleDateString("en-GB", { day: "numeric", month: "short" })} –{" "}
            {now.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
          </span>
        </div>
      </div>

      <section className="tb-kpis" aria-label="Live club figures">
        <div className="tb-stat">
          <div className="tb-row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
            <div>
              <span className="tb-stat__label">Total Members</span>
              <div className="tb-stat__value">{formatCount(s.totalMembers)}</div>
            </div>
            <span className="tb-dash-kpiicon" aria-hidden="true">
              <Users size={20} />
            </span>
          </div>
          <p className="tb-stat__sub">
            {formatCount(s.activeMembers)} active · {formatCount(s.pendingMembers)} pending
          </p>
        </div>
        <div className="tb-stat">
          <div className="tb-row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
            <div>
              <span className="tb-stat__label">Active Rate</span>
              <div className="tb-stat__value">{activeShare}%</div>
            </div>
            <span className="tb-dash-kpiicon" aria-hidden="true">
              <ClipboardCheck size={20} />
            </span>
          </div>
          <p className="tb-stat__sub">Share of memberships currently active</p>
        </div>
        <div className="tb-stat">
          <div className="tb-row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
            <div>
              <span className="tb-stat__label">Teams</span>
              <div className="tb-stat__value">{formatCount(s.totalTeams)}</div>
            </div>
            <span className="tb-dash-kpiicon" aria-hidden="true">
              <Volleyball size={20} />
            </span>
          </div>
          <p className="tb-stat__sub">{formatCount(s.upcomingFixtures)} upcoming fixtures</p>
        </div>
        <div className="tb-stat">
          <div className="tb-row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
            <div>
              <span className="tb-stat__label">Pending Applications</span>
              <div className="tb-stat__value">{formatCount(s.pendingApplications)}</div>
            </div>
            <span className="tb-dash-kpiicon" aria-hidden="true">
              <UserCheck size={20} />
            </span>
          </div>
          <p className="tb-stat__sub">Awaiting a club decision</p>
        </div>
      </section>

      <div className="tb-split">
        <div className="tb-stack">
          <Card>
            <div className="tb-cardhead">
              <div>
                <h2>Membership Mix</h2>
                <p className="tb-dash-caption">Status distribution across this club</p>
              </div>
              <Badge tone="slate">{formatCount(s.totalMembers)} members</Badge>
            </div>
            <div className="tb-stack" style={{ gap: "var(--d-space-md)" }}>
              {[
                { label: "Active", value: s.activeMembers, tone: "var(--d-secondary-fixed)" },
                { label: "Pending", value: s.pendingMembers, tone: "#f59e0b" },
                { label: "Suspended", value: s.suspendedMembers, tone: "var(--d-error)" },
              ].map((row) => {
                const pct = s.totalMembers > 0 ? Math.round((row.value / s.totalMembers) * 100) : 0;
                return (
                  <div key={row.label} className="tb-stack" style={{ gap: "var(--d-space-xs)" }}>
                    <div className="tb-row" style={{ justifyContent: "space-between" }}>
                      <span className="tb-stat__sub" style={{ fontWeight: 700 }}>
                        {row.label}
                      </span>
                      <span className="tb-stat__sub">
                        {formatCount(row.value)} · {pct}%
                      </span>
                    </div>
                    <div className="tb-dash-meter">
                      <div
                        className="tb-dash-meter__fill"
                        style={{ width: `${pct}%`, background: row.tone }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          <Card>
            <div className="tb-cardhead">
              <div>
                <h2>Recent Registrations</h2>
                <p className="tb-dash-caption">Newest memberships in this club</p>
              </div>
              <a className="tb-link" href="/members">
                View all
              </a>
            </div>
            {data.registrations.length === 0 ? (
              <EmptyState
                title="No members yet"
                description="Members added to this club will appear here."
              />
            ) : (
              <ul className="tb-list">
                {data.registrations.map((r) => (
                  <li className="tb-list__item" key={r.membershipId}>
                    <div className="tb-list__main">
                      <p className="tb-list__title">{r.name}</p>
                      <p className="tb-list__sub">{r.email ?? "No email on file"}</p>
                    </div>
                    <Badge
                      tone={
                        r.status === "active"
                          ? "mint"
                          : r.status === "pending"
                            ? "warning"
                            : r.status === "suspended"
                              ? "danger"
                              : "slate"
                      }
                    >
                      {r.status}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="tb-stack">
          <Card>
            <div className="tb-cardhead">
              <div>
                <h2>Club Snapshot</h2>
                <p className="tb-dash-caption">Live counts</p>
              </div>
            </div>
            <dl className="tb-kv">
              <dt>Active members</dt>
              <dd>{formatCount(s.activeMembers)}</dd>
              <dt>Pending members</dt>
              <dd>{formatCount(s.pendingMembers)}</dd>
              <dt>Suspended</dt>
              <dd>{formatCount(s.suspendedMembers)}</dd>
              <dt>Teams</dt>
              <dd>{formatCount(s.totalTeams)}</dd>
              <dt>Upcoming fixtures</dt>
              <dd>{formatCount(s.upcomingFixtures)}</dd>
            </dl>
          </Card>

          <Card>
            <div className="tb-cardhead">
              <div>
                <h2>Saved Reports</h2>
                <p className="tb-dash-caption">Exports and scheduled reports</p>
              </div>
              <Badge tone="slate">0 saved</Badge>
            </div>
            <EmptyState
              title="No saved reports"
              description="Report saving and export are not enabled in this release. The figures on this page are calculated from live club records."
            />
          </Card>
        </div>
      </div>
    </div>
  );
}
