import { notFound } from "next/navigation";
import { Alert, Badge, Card, EmptyState } from "@teambaze/ui";
import {
  getCoachSquadRoster,
  getDb,
  listCoachFixtures,
  listCoachSquads,
} from "@teambaze/database";
import { ArrowLeft, ClipboardList, HeartPulse, ShieldCheck, Users } from "lucide-react";
import { getCoachWorkspace } from "../../../../../lib/coach-workspace";
import { formatDate } from "../../../../../lib/club-workspace-format";

/**
 * Squad Details — Coach Flow screen 3 (design: TeamBaze/coach-flow-2-squad-details.html).
 *
 * Identity header + real roster table (jersey, role, joined date), plus the
 * design's readiness/tactical panels rendered as honest "not tracked yet"
 * states where the schema has no backing.
 *
 * ACCESS: gated by getCoachWorkspace() AND isCoachOfSquad() inside
 * getCoachSquadRoster() — a squad id from another club or an unassigned
 * squad renders notFound(), never the roster.
 */
export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ teamId: string }>;
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

const TYPE_LABEL: Record<string, string> = {
  coach: "Coach",
  player: "Player",
  captain: "Captain",
};

export default async function SquadDetailsPage({ params }: Props) {
  const { teamId } = await params;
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
          You need an active club membership to view squad details.
        </Alert>
      </div>
    );
  }

  // Authorizes this exact squad: null result means "not yours" -> 404.
  const roster = await getCoachSquadRoster(getDb(), club.id, workspace.user.id, teamId);
  if (roster === null) notFound();

  const squads = await listCoachSquads(getDb(), club.id, workspace.user.id);
  const squad = squads.find((s) => s.teamId === teamId);
  const upcoming = await listCoachFixtures(getDb(), club.id, workspace.user.id, { upcoming: true });
  const nextFixture = upcoming.find((f) => f.squadId === teamId) ?? null;

  const players = roster.filter((entry) => entry.membershipType !== "coach");
  const staff = roster.filter((entry) => entry.membershipType === "coach");

  return (
    <div className="tb-page">
      <a
        className="tb-link"
        href="/coach/squads"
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
        My Squads
      </a>

      {/* Identity header */}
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
        <Badge tone="periwinkle">
          {squad?.ageGroup ? `Age group ${squad.ageGroup}` : "Senior squad"}
        </Badge>
        <h1
          style={{
            margin: 0,
            fontSize: "var(--d-font-headline-lg, 2rem)",
            lineHeight: 1.25,
          }}
        >
          {squad?.name ?? "Squad"}
        </h1>
        <p style={{ margin: 0, fontSize: "var(--d-font-body-sm, 0.875rem)", opacity: 0.9 }}>
          {club.name} · {players.length} {players.length === 1 ? "player" : "players"} ·{" "}
          {staff.length} {staff.length === 1 ? "coach" : "coaching staff"} · Next fixture:{" "}
          {nextFixture
            ? `${nextFixture.homeTeamName ?? "?"} vs ${nextFixture.awayTeamName ?? "?"}${
                nextFixture.scheduledAt ? ` (${formatDate(nextFixture.scheduledAt)})` : ""
              }`
            : "none scheduled"}
        </p>
      </header>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 22rem), 1fr))",
          gap: "var(--d-space-lg)",
          marginBottom: "var(--d-space-lg)",
        }}
      >
        {/* Readiness — availability has no table yet (honesty rule). */}
        <Card>
          <EmptyState
            title="Fit & availability not tracked yet"
            description="The design calls for available/doubtful/injured counts per squad. Availability tracking has no schema yet; nothing here is invented."
          />
        </Card>
        {/* Tactical notes — needs a persistence decision first. */}
        <Card>
          <EmptyState
            title="Matchday XI strategy — coming with notes storage"
            description="Tactical notes and matchday plans will land with the coach-notes feature; they are deliberately blank until that exists."
          />
        </Card>
      </div>

      {/* Roster table — real rows only */}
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
          <h2 style={{ margin: 0, fontSize: "var(--d-font-headline-md, 1.5rem)" }}>Roster</h2>
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "0.375rem",
              fontSize: "var(--d-font-label-md, 0.75rem)",
              color: "var(--d-on-surface-variant, #45474c)",
            }}
          >
            <Users size={14} aria-hidden="true" />
            Active members of this squad
          </span>
        </div>

        {roster.length === 0 ? (
          <div style={{ padding: "0 var(--d-space-lg) var(--d-space-lg)" }}>
            <EmptyState
              title="No members yet"
              description="This squad has no active memberships. Club Admin adds members under Members & Roles."
            />
          </div>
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
                  <th style={{ padding: "var(--d-space-sm)" }}>Jersey</th>
                  <th style={{ padding: "var(--d-space-sm)" }}>Role</th>
                  <th style={{ padding: "var(--d-space-sm)" }}>Joined</th>
                </tr>
              </thead>
              <tbody>
                {roster.map((entry) => (
                  <tr
                    key={entry.teamMembershipId}
                    style={{ borderBottom: "1px solid var(--d-surface-low, #eff4ff)" }}
                  >
                    <td style={{ padding: "var(--d-space-sm) var(--d-space-lg)" }}>
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "var(--d-space-sm)",
                        }}
                      >
                        <span
                          aria-hidden="true"
                          style={{
                            width: "1.75rem",
                            height: "1.75rem",
                            borderRadius: "50%",
                            background:
                              entry.membershipType === "coach"
                                ? "var(--d-secondary-container, #5cfcd3)"
                                : "var(--d-surface-variant, #d3e4fe)",
                            color: "var(--d-on-surface, #0b1c30)",
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: "0.625rem",
                            fontWeight: 700,
                          }}
                        >
                          {initials(entry.name)}
                        </span>
                        {entry.membershipType === "player" ? (
                          <a
                            className="tb-link"
                            href={`/coach/squads/${teamId}/players/${entry.userId}`}
                            style={{ fontWeight: 600 }}
                          >
                            {entry.name}
                          </a>
                        ) : (
                          entry.name
                        )}
                      </span>
                    </td>
                    <td style={{ padding: "var(--d-space-sm)" }}>
                      {entry.jerseyNumber != null ? `#${entry.jerseyNumber}` : "—"}
                    </td>
                    <td style={{ padding: "var(--d-space-sm)" }}>
                      {TYPE_LABEL[entry.membershipType] ?? entry.membershipType}
                    </td>
                    <td style={{ padding: "var(--d-space-sm)" }}>{formatDate(entry.joinedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Design's guardrail callout, kept honest */}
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
        <ShieldCheck
          size={22}
          aria-hidden="true"
          style={{ flexShrink: 0, marginTop: "0.125rem" }}
        />
        <div style={{ display: "flex", flexDirection: "column", gap: "0.125rem" }}>
          <strong style={{ fontSize: "var(--d-font-label-md, 0.75rem)" }}>
            Only coaches assigned to this squad can see it
          </strong>
          <p
            style={{
              margin: 0,
              fontSize: "var(--d-font-body-sm, 0.875rem)",
              color: "var(--d-on-surface-variant, #45474c)",
            }}
          >
            Squad membership checks run server-side for every request. Medical records,
            safeguarding detail and contact numbers are intentionally excluded from coach views.
          </p>
        </div>
      </div>

      {/* Signposts toward the next screens without dead links */}
      <div
        style={{
          marginTop: "var(--d-space-lg)",
          display: "flex",
          gap: "var(--d-space-md)",
          flexWrap: "wrap",
        }}
      >
        <a
          className="tb-link"
          href="/coach/fixtures"
          style={{ display: "inline-flex", alignItems: "center", gap: "0.375rem", fontWeight: 600 }}
        >
          <ClipboardList size={16} aria-hidden="true" />
          Fixtures &amp; Matchday
        </a>
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "0.375rem",
            fontSize: "var(--d-font-body-sm, 0.875rem)",
            color: "var(--d-on-surface-variant, #45474c)",
          }}
        >
          <HeartPulse size={16} aria-hidden="true" />
          Player profiles arrive with the next screens
        </span>
      </div>
    </div>
  );
}