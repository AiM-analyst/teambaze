import { notFound } from "next/navigation";
import { Alert, Badge, Card, EmptyState } from "@teambaze/ui";
import {
  getCoachPlayerDetail,
  getCoachSquadRoster,
  getDb,
} from "@teambaze/database";
import { ArrowLeft, HeartPulse, Mail, Shirt, UserRound } from "lucide-react";
import { getCoachWorkspace } from "../../../../../../../lib/coach-workspace";
import { formatDate, initials } from "../../../../../../../lib/club-workspace-format";

/**
 * Player Profile — Coach Flow screen 5 (design supplied by the user:
 * Player Profile layout with identity header, performance stats, readiness
 * and medical panels).
 *
 * Only real schema-backed fields are rendered: identity, jersey, squad,
 * joined date, and the player_profiles columns (date of birth, player
 * number, dominant hand, playing position). Batting average, readiness
 * scores, medical history and equipment sizes have no backing table, so
 * those panels are honest "not tracked yet" states — the product must keep
 * working, and stay honest, when real data starts arriving.
 *
 * ACCESS: getCoachWorkspace() + getCoachSquadRoster()/getCoachPlayerDetail(),
 * both of which enforce club AND squad scoping server-side. A player or
 * coach outside this squad gets notFound(), never another team's profile.
 */
export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ teamId: string; userId: string }>;
}

export default async function PlayerProfilePage({ params }: Props) {
  const { teamId, userId } = await params;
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
          You need an active club membership to view player profiles.
        </Alert>
      </div>
    );
  }

  // Squad gate first (null = not your squad -> 404), then the player lookup,
  // which independently re-checks the same rule and requires an active
  // player membership on this squad.
  const roster = await getCoachSquadRoster(getDb(), club.id, workspace.user.id, teamId);
  if (roster === null) notFound();
  const squadName = coach.squads.find((s) => s.teamId === teamId)?.name ?? "Squad";

  const player = await getCoachPlayerDetail(getDb(), club.id, workspace.user.id, teamId, userId);
  if (player === null) notFound();

  return (
    <div className="tb-page">
      <a
        className="tb-link"
        href={`/coach/squads/${teamId}`}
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
        Squad roster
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
          alignItems: "center",
          gap: "var(--d-space-md)",
          marginBottom: "var(--d-space-lg)",
          flexWrap: "wrap",
        }}
      >
        <span
          aria-hidden="true"
          style={{
            width: "3.5rem",
            height: "3.5rem",
            borderRadius: "50%",
            background: "var(--d-secondary-container, #5cfcd3)",
            color: "var(--d-on-secondary-fixed, #002018)",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: "1.125rem",
            fontWeight: 700,
            flexShrink: 0,
          }}
        >
          {initials(player.name)}
        </span>
        <div style={{ display: "flex", flexDirection: "column", gap: "0.25rem", minWidth: 0 }}>
          <h1
            style={{
              margin: 0,
              fontSize: "var(--d-font-headline-lg, 2rem)",
              lineHeight: 1.25,
            }}
          >
            {player.name}
          </h1>
          <p style={{ margin: 0, fontSize: "var(--d-font-body-sm, 0.875rem)", opacity: 0.9 }}>
            {club.name} · {squadName} · {player.playingPosition ?? "Position not set"}
            {player.jerseyNumber != null ? ` · #${player.jerseyNumber}` : ""} · Joined{" "}
            {formatDate(player.joinedAt)}
          </p>
        </div>
      </header>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 22rem), 1fr))",
          gap: "var(--d-space-lg)",
        }}
      >
        {/* Profile facts — real player_profiles columns */}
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
              <UserRound size={18} aria-hidden="true" />
              Player details
            </h2>
            <dl
              style={{
                margin: 0,
                display: "grid",
                gridTemplateColumns: "auto 1fr",
                gap: "var(--d-space-sm) var(--d-space-md)",
                fontSize: "var(--d-font-body-sm, 0.875rem)",
              }}
            >
              <dt style={{ color: "var(--d-on-surface-variant, #45474c)" }}>Jersey</dt>
              <dd style={{ margin: 0 }}>
                {player.jerseyNumber != null ? `#${player.jerseyNumber}` : "Not assigned"}
              </dd>
              <dt style={{ color: "var(--d-on-surface-variant, #45474c)" }}>Playing position</dt>
              <dd style={{ margin: 0 }}>{player.playingPosition ?? "Not set"}</dd>
              <dt style={{ color: "var(--d-on-surface-variant, #45474c)" }}>Player number</dt>
              <dd style={{ margin: 0 }}>{player.playerNumber ?? "Not set"}</dd>
              <dt style={{ color: "var(--d-on-surface-variant, #45474c)" }}>Dominant hand</dt>
              <dd style={{ margin: 0 }}>
                {player.dominantHand
                  ? player.dominantHand.charAt(0).toUpperCase() + player.dominantHand.slice(1)
                  : "Not set"}
              </dd>
              <dt style={{ color: "var(--d-on-surface-variant, #45474c)" }}>Date of birth</dt>
              <dd style={{ margin: 0 }}>
                {player.dateOfBirth ? formatDate(player.dateOfBirth) : "Not on file"}
              </dd>
              <dt style={{ color: "var(--d-on-surface-variant, #45474c)" }}>Email</dt>
              <dd style={{ margin: 0, display: "flex", alignItems: "center", gap: "0.25rem" }}>
                <Mail size={13} aria-hidden="true" />
                {player.email}
              </dd>
            </dl>
          </div>
        </Card>

        {/* Squad membership summary */}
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
              <Shirt size={18} aria-hidden="true" />
              Squad membership
            </h2>
            <div style={{ display: "flex", flexDirection: "column", gap: "var(--d-space-sm)" }}>
              <p style={{ margin: 0, fontSize: "var(--d-font-body-sm, 0.875rem)" }}>
                <Badge tone="periwinkle">Active</Badge> member of this squad since{" "}
                {formatDate(player.joinedAt)}.
              </p>
              <p
                style={{
                  margin: 0,
                  fontSize: "var(--d-font-body-sm, 0.875rem)",
                  color: "var(--d-on-surface-variant, #45474c)",
                }}
              >
                Membership history, captaincy and squad transfers will appear here once the club
                records them — nothing is inferred.
              </p>
            </div>
          </div>
        </Card>

        {/* Design's performance stats — no backing schema yet */}
        <Card>
          <EmptyState
            title="Batting & performance stats not tracked yet"
            description="The design shows batting average, strike rate and run graphs. Player statistics have no schema yet, so nothing is invented — these panels fill in automatically when the stats tables land."
          />
        </Card>

        {/* Design's readiness panel — no backing schema yet */}
        <Card>
          <EmptyState
            title="Readiness not tracked yet"
            description="Fitness scores and workload readiness come from monitoring data the club has not connected. No number is shown rather than a fake one."
            action={<HeartPulse size={16} aria-hidden="true" />}
          />
        </Card>

        {/* Design's medical panel — safeguarding-sensitive, excluded by rule */}
        <Card>
          <EmptyState
            title="Medical records stay off coach screens"
            description="Injuries, medical notes and emergency contact detail are safeguarding data. They are intentionally excluded from coach views, per the workspace guardrail."
          />
        </Card>
      </div>

      {/* Guardrail callout, kept honest */}
      <div
        style={{
          marginTop: "var(--d-space-lg)",
          padding: "var(--d-space-md)",
          borderRadius: "var(--d-radius-xl, 0.75rem)",
          background: "var(--d-surface-low)",
          fontSize: "var(--d-font-body-sm, 0.875rem)",
          color: "var(--d-on-surface-variant, #45474c)",
        }}
      >
        You can see this profile because you are an assigned coach on this squad. Profile access
        is checked server-side against real memberships on every request.
      </div>
    </div>
  );
}