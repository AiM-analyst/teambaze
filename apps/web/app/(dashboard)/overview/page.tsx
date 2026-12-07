import { Alert, Badge, Card, EmptyState } from "@teambaze/ui";
import { getDb, getClubDashboardData } from "@teambaze/database";
import {
  activityLabel,
  formatCount,
  formatRelativeDay,
  getWorkspace,
} from "../../../lib/club-workspace";
import {
  ArrowUp,
  CalendarCheck,
  CalendarDays,
  History,
  Receipt,
  ShieldCheck,
  Sparkles,
  Terminal,
  User,
  Volleyball,
} from "lucide-react";

/**
 * Club Admin overview — implemented from the supplied Stitch dashboard design.
 *
 * Layout follows the design: greeting header with quick actions, the Ask
 * TeamBaze copilot band, four KPI tiles, then a two-column workspace (fixtures
 * + registrations on the left, membership + activity on the right).
 *
 * Every figure is real and tenant-scoped: the workspace was resolved and
 * authorised by the layout, so each count below belongs to the ACTIVE club.
 * Where a data source does not exist yet the card shows an honest empty state
 * rather than a fabricated number.
 */
export const dynamic = "force-dynamic";

function greeting(now: Date): string {
  const hour = now.getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] || name;
}

export default async function OverviewPage() {
  const workspace = await getWorkspace();
  if (!workspace?.club) {
    return (
      <div className="tb-page">
        <Alert tone="warning" title="No active club">
          You need an active club membership to view this dashboard.
        </Alert>
      </div>
    );
  }

  let data;
  try {
    data = await getClubDashboardData(getDb(), workspace.club.id);
  } catch {
    return (
      <div className="tb-page">
        <Alert tone="danger" title="Dashboard unavailable">
          We couldn&apos;t load this club&apos;s data. Reload the page to try again; if it
          keeps happening, contact your club administrator.
        </Alert>
      </div>
    );
  }

  const s = data.summary;
  const now = new Date();
  const canSeeMembers = workspace.permissions.includes("members.view");
  const canSeeFinance = workspace.permissions.includes("finance.view");
  const canSeeFixtures = workspace.permissions.includes("fixtures.view");

  return (
    <div className="tb-page">
      {/* ---- Header: greeting + quick actions ---- */}
      <header className="tb-page__head">
        <div>
          <h1>
            {greeting(now)}, {firstName(workspace.user.name)}
          </h1>
          <p>Here&apos;s what&apos;s happening with {workspace.club.name} today.</p>
        </div>
        <div className="tb-dash-toolbar">
          <span className="tb-dash-select" aria-label="Current period">
            <CalendarDays size={20} aria-hidden="true" />
            {now.toLocaleDateString("en-GB", {
              weekday: "short",
              day: "numeric",
              month: "short",
              year: "numeric",
            })}
          </span>
          <span className="tb-dash-select" aria-label="Teams in this club">
            <ShieldCheck size={20} aria-hidden="true" />
            All Teams ({formatCount(s.totalTeams)})
          </span>
        </div>
      </header>

      {/* ---- Ask TeamBaze copilot band ---- */}
      <section className="tb-dash-copilot" aria-label="Ask TeamBaze">
        <div className="tb-dash-copilot__glow" aria-hidden="true" />
        <div className="tb-dash-copilot__inner">
          <div className="tb-dash-copilot__head">
            <div className="tb-row" style={{ gap: "var(--d-space-sm)" }}>
              <span className="tb-dash-copilot__badge" aria-hidden="true">
                <Sparkles size={20} />
              </span>
              <div>
                <div className="tb-row" style={{ gap: "var(--d-space-xs)" }}>
                  <p className="tb-dash-copilot__title">Ask TeamBaze</p>
                  <span className="tb-dash-copilot__tag">Copilot Beta</span>
                </div>
                <p className="tb-dash-copilot__sub">
                  Natural language club operations copilot &amp; instant automation
                </p>
              </div>
            </div>
            <span className="tb-dash-copilot__status">
              <span className="tb-dash-copilot__dot" aria-hidden="true" />
              {workspace.club.name}: live data connected
            </span>
          </div>

          <form className="tb-dash-copilot__inputrow" action="/ask-ai" method="get">
            <Terminal size={20} aria-hidden="true" style={{ marginLeft: "0.5rem" }} />
            <input
              className="tb-dash-copilot__input"
              type="text"
              name="q"
              placeholder="Ask me to manage your club, assign coaches, check availability, or send invoice blasts..."
              aria-label="Ask TeamBaze"
            />
            <button className="tb-dash-copilot__send" type="submit" aria-label="Send">
              <ArrowUp size={20} />
            </button>
          </form>

          <div className="tb-dash-copilot__chips">
            <span
              className="tb-dash-copilot__status"
              style={{ textTransform: "uppercase", letterSpacing: "0.08em" }}
            >
              Quick prompts:
            </span>
            <a className="tb-dash-copilot__chip" href="/ask-ai?q=Who+is+unavailable+for+the+next+match%3F">
              Who is unavailable for the next match?
            </a>
            <a className="tb-dash-copilot__chip" href="/ask-ai?q=Create+a+training+session">
              Create a training session
            </a>
            <a className="tb-dash-copilot__chip" href="/ask-ai?q=Show+outstanding+member+fees">
              Show outstanding member fees
            </a>
          </div>
        </div>
      </section>

      {/* ---- KPI tiles ---- */}
      <section className="tb-kpis" aria-label="Key metrics">
        <div className="tb-stat">
          <div className="tb-row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
            <div>
              <span className="tb-stat__label">Total Members</span>
              <div className="tb-stat__value">{formatCount(s.totalMembers)}</div>
            </div>
            <span
              aria-hidden="true"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                width: "2.5rem",
                height: "2.5rem",
                borderRadius: "var(--d-radius-lg)",
                background: "var(--d-surface-low)",
              }}
            >
              <User size={20} />
            </span>
          </div>
          <div className="tb-row" style={{ gap: "var(--d-space-xs)" }}>
            <Badge tone="mint">{formatCount(s.activeMembers)} active</Badge>
            <span className="tb-stat__sub">of {formatCount(s.totalMembers)} memberships</span>
          </div>
          <p className="tb-stat__sub">
            {formatCount(s.pendingMembers)} pending · {formatCount(s.suspendedMembers)} suspended
          </p>
        </div>

        <div className="tb-stat">
          <div className="tb-row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
            <div>
              <span className="tb-stat__label">Teams</span>
              <div className="tb-stat__value">{formatCount(s.totalTeams)}</div>
            </div>
            <span
              aria-hidden="true"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                width: "2.5rem",
                height: "2.5rem",
                borderRadius: "var(--d-radius-lg)",
                background: "var(--d-surface-low)",
              }}
            >
              <Volleyball size={20} />
            </span>
          </div>
          <div className="tb-row" style={{ gap: "var(--d-space-xs)" }}>
            <Badge tone="slate">Club squads</Badge>
          </div>
          <p className="tb-stat__sub">Squads registered in this club</p>
        </div>

        <div className="tb-stat">
          <div className="tb-row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
            <div>
              <span className="tb-stat__label">Upcoming Fixtures</span>
              <div className="tb-stat__value">{formatCount(s.upcomingFixtures)}</div>
            </div>
            <span
              aria-hidden="true"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                width: "2.5rem",
                height: "2.5rem",
                borderRadius: "var(--d-radius-lg)",
                background: "var(--d-surface-low)",
              }}
            >
              <CalendarCheck size={20} />
            </span>
          </div>
          <div className="tb-row" style={{ gap: "var(--d-space-xs)" }}>
            <Badge tone="slate">Scheduled</Badge>
          </div>
          <p className="tb-stat__sub">Matches still to be played</p>
        </div>

        <div className="tb-stat">
          <div className="tb-row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
            <div>
              <span className="tb-stat__label">Pending Applications</span>
              <div className="tb-stat__value">{formatCount(s.pendingApplications)}</div>
            </div>
            <span
              aria-hidden="true"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                width: "2.5rem",
                height: "2.5rem",
                borderRadius: "var(--d-radius-lg)",
                background: s.pendingApplications > 0 ? "var(--d-error-container)" : "var(--d-surface-low)",
                color: s.pendingApplications > 0 ? "var(--d-error)" : "inherit",
              }}
            >
              <Receipt size={20} />
            </span>
          </div>
          <div className="tb-row" style={{ gap: "var(--d-space-xs)" }}>
            {s.pendingApplications > 0 ? (
              <Badge tone="danger">Needs review</Badge>
            ) : (
              <Badge tone="mint">All clear</Badge>
            )}
          </div>
          <p className="tb-stat__sub">Registration applications awaiting a decision</p>
        </div>
      </section>

      {/* ---- Workspace: two columns ---- */}
      <div className="tb-split">
        <div className="tb-stack">
          <Card>
            <div className="tb-cardhead">
              <div>
                <div className="tb-row" style={{ gap: "var(--d-space-xs)" }}>
                  <h2>Recent Registrations</h2>
                  <Badge tone="slate">{formatCount(data.registrations.length)} latest</Badge>
                </div>
                <p className="tb-dash-caption">Newest memberships in this club</p>
              </div>
              {canSeeMembers && (
                <a className="tb-link" href="/members">
                  View Members
                </a>
              )}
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
                      <p className="tb-list__sub">
                        Joined {formatRelativeDay(r.createdAt)} · {r.email ?? "No email on file"}
                      </p>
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

          <Card>
            <div className="tb-cardhead">
              <div>
                <h2>Membership Breakdown</h2>
                <p className="tb-dash-caption">Status of every membership in this club</p>
              </div>
              {canSeeMembers && (
                <a className="tb-link" href="/members">
                  Manage Members
                </a>
              )}
            </div>
            <dl className="tb-kv">
              <dt>Active</dt>
              <dd>{formatCount(s.activeMembers)}</dd>
              <dt>Pending approval</dt>
              <dd>{formatCount(s.pendingMembers)}</dd>
              <dt>Suspended</dt>
              <dd>{formatCount(s.suspendedMembers)}</dd>
              <dt>All memberships</dt>
              <dd>{formatCount(s.totalMembers)}</dd>
              <dt>Registration applications</dt>
              <dd>{formatCount(s.pendingApplications)} pending</dd>
            </dl>
          </Card>
        </div>

        <div className="tb-stack">
          <Card>
            <div className="tb-cardhead">
              <div>
                <h2>Club Snapshot</h2>
                <p className="tb-dash-caption">Live counts for {workspace.club.name}</p>
              </div>
              {canSeeFixtures && (
                <a className="tb-link" href="/fixtures">
                  Fixtures
                </a>
              )}
            </div>
            <dl className="tb-kv">
              <dt>Teams</dt>
              <dd>{formatCount(s.totalTeams)}</dd>
              <dt>Upcoming fixtures</dt>
              <dd>{formatCount(s.upcomingFixtures)}</dd>
              <dt>Club</dt>
              <dd>{workspace.club.name}</dd>
            </dl>
            {canSeeFinance && (
              <p className="tb-dash-caption" style={{ marginTop: "var(--d-space-md)" }}>
                <a className="tb-link" href="/payments">
                  Open club finance
                </a>
              </p>
            )}
          </Card>

          <Card>
            <div className="tb-cardhead">
              <div>
                <h2>Recent Activity</h2>
                <p className="tb-dash-caption">Audited changes in this club</p>
              </div>
              <a className="tb-link" href="/settings">
                Security
              </a>
            </div>
            {data.activity.length === 0 ? (
              <EmptyState
                title="No recent activity"
                description="Member changes and security events in this club will appear here."
              />
            ) : (
              <div className="tb-dash-timeline">
                {data.activity.map((a) => (
                  <div className="tb-dash-timeline__item" key={a.id}>
                    <span className="tb-dash-timeline__icon" aria-hidden="true">
                      <History size={16} />
                    </span>
                    <div className="tb-dash-timeline__body">
                      <div className="tb-dash-timeline__head">
                        <span className="tb-dash-timeline__title">{activityLabel(a.action)}</span>
                        <span className="tb-dash-timeline__time">
                          {formatRelativeDay(a.createdAt)}
                        </span>
                      </div>
                      <p className="tb-dash-timeline__text">{a.actorName}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
