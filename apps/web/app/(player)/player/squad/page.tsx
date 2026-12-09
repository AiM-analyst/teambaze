import { Alert, Badge, Card, EmptyState } from "@teambaze/ui";
import { getDb, getPlayerPortalSummary, getTeamRoster } from "@teambaze/database";
import { UsersRound } from "lucide-react";
import { getPlayerPortal } from "../../../../lib/player-portal";
import { formatDate } from "../../../../lib/club-workspace-format";

/**
 * Player My Squad — Player Flow screen 3.
 *
 * Built from the approved design (TeamBaze player squad) on existing
 * TeamBaze tokens. Rosters are real rows: only the teams the player belongs
 * to (their own team memberships), and only that team's active roster.
 *
 * HONESTY RULE: availability toggles, injury status and league table
 * position have no backing tables or write paths yet — the page states that
 * plainly instead of showing invented rows.
 */
export const dynamic = "force-dynamic";

export default async function PlayerSquadPage() {
  const portal = await getPlayerPortal();
  if (!portal) {
    return (
      <div className="tb-page">
        <Alert tone="warning" title="Player Portal not available">
          You need an active club membership to view your squads.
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
          You need an active club membership to view your squads.
        </Alert>
      </div>
    );
  }

  let data;
  try {
    data = await getPlayerPortalSummary(getDb(), club.id, workspace.user.id);
  } catch {
    return (
      <div className="tb-page">
        <Alert tone="danger" title="Squads unavailable">
          We couldn&apos;t load your squads. Reload to try again; if it keeps
          happening, contact your club administrator.
        </Alert>
      </div>
    );
  }

  // Rosters for MY teams only — the team ids come from the caller's own
  // memberships, never from the request.
  const db = getDb();
  const rosterByTeam = new Map<string, Awaited<ReturnType<typeof getTeamRoster>>>();
  for (const team of data.teams) {
    rosterByTeam.set(team.teamId, await getTeamRoster(db, club.id, team.teamId));
  }

  return (
    <div className="tb-page">
      <header className="tb-page__head">
        <div>
          <h1>My Squads</h1>
          <p>
            {data.teams.length
              ? `The teams you play for at ${club.name}.`
              : `Your team assignments at ${club.name}.`}
          </p>
        </div>
        <UsersRound size={20} aria-hidden="true" />
      </header>

      <Alert tone="info" title="Availability & injuries not tracked yet">
        Training availability toggles, injury flags and league table position
        have no data source in the club system yet, so they are not shown here
        rather than guessed.
      </Alert>

      {data.teams.length ? (
        data.teams.map((team) => {
          const roster = rosterByTeam.get(team.teamId) ?? [];
          const others = (roster ?? []).filter((r) => r.userId !== workspace.user.id);
          return (
            <Card key={team.teamId}>
              <div className="tb-cardhead">
                <div>
                  <h2>{team.name}</h2>
                  <p className="tb-dash-caption">
                    {roster?.length ?? 0} {roster?.length === 1 ? "member" : "members"}
                    {team.jerseyNumber != null
                      ? ` · your cap #${String(team.jerseyNumber).padStart(2, "0")}`
                      : ""}
                  </p>
                </div>
                <Badge tone="slate">
                  Since {formatDate(team.joinedAt, { year: "numeric", month: "short" })}
                </Badge>
              </div>
              {others.length ? (
                <dl className="tb-kv">
                  {others.map((mate) => (
                    <div
                      key={mate.userId}
                      className="tb-row"
                      style={{ justifyContent: "space-between", gap: "var(--d-space-sm)" }}
                    >
                      <dt style={{ margin: 0 }}>{mate.name}</dt>
                      <dd style={{ margin: 0 }}>
                        {mate.jerseyNumber != null
                          ? `Cap #${String(mate.jerseyNumber).padStart(2, "0")}`
                          : "No cap number"}{" "}
                        · {mate.membershipType}
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <EmptyState
                  title="No other members yet"
                  description="You are the only member on this team so far. New teammates appear here once the club adds them."
                />
              )}
            </Card>
          );
        })
      ) : (
        <Card>
          <EmptyState
            title="No team yet"
            description="A club administrator adds you to teams in Members & Teams. Your squad lists appear here automatically."
          />
        </Card>
      )}
    </div>
  );
}