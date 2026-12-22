"use client";

import * as React from "react";
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Modal,
  Select,
  TextInput,
} from "@teambaze/ui";
import {
  teamApi,
  type AssignableMember,
  type RosterEntry,
  type TeamSummary,
} from "../../lib/club-ops-api";
import "./teams.css";
import {
  ArrowUpRight,
  Plus,
  UserCheck,
  Users,
  Volleyball,
} from "lucide-react";

const PLAYER_SQUAD_ROLES = [{ value: "player", label: "Player" }];
const COACH_SQUAD_ROLES = [
  { value: "coach", label: "Coach" },
  { value: "manager", label: "Manager" },
  { value: "scorer", label: "Scorer" },
  { value: "volunteer", label: "Volunteer" },
];

const TEAM_STATUSES = [
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
  { value: "archived", label: "Archived" },
];

function message(error: string, fallback: string): string {
  const known: Record<string, string> = {
    forbidden: "Your role does not allow that change.",
    unauthenticated: "Your session expired. Sign in again.",
    not_found: "That record no longer exists in this club.",
    duplicate_slug: "Another team in this club already uses that name.",
    not_a_club_member: "That person does not hold an active membership in this club.",
    network_error: "Could not reach the server. Check your connection and try again.",
  };
  return known[error] ?? fallback;
}

export function TeamsWorkspace({
  clubId,
  permissions,
  clubLogoUrl,
}: {
  clubId: string;
  permissions: string[];
  clubLogoUrl?: string | null;
}) {
  const canManage = permissions.includes("teams.manage");
  const [teams, setTeams] = React.useState<TeamSummary[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [reloadToken, setReloadToken] = React.useState(0);

  const [createOpen, setCreateOpen] = React.useState(false);
  const [newName, setNewName] = React.useState("");
  const [newAge, setNewAge] = React.useState("");
  const [createBusy, setCreateBusy] = React.useState(false);
  const [createError, setCreateError] = React.useState<string | null>(null);

  const [query, setQuery] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("");
  const [selected, setSelected] = React.useState<TeamSummary | null>(null);

  const refresh = React.useCallback(() => setReloadToken((n) => n + 1), []);

  React.useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    teamApi
      .list(clubId)
      .then((result) => {
        if (controller.signal.aborted) return;
        if (!result.ok) {
          setError(message(result.error, "Teams could not be loaded."));
          setTeams([]);
          return;
        }
        setTeams(result.data.teams);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [clubId, reloadToken]);

  async function createTeam(e: React.FormEvent) {
    e.preventDefault();
    setCreateBusy(true);
    setCreateError(null);
    const result = await teamApi.create(clubId, {
      name: newName.trim(),
      ageGroup: newAge.trim() || undefined,
    });
    setCreateBusy(false);
    if (!result.ok) {
      setCreateError(message(result.error, "That team could not be created."));
      return;
    }
    setNewName("");
    setNewAge("");
    setCreateOpen(false);
    refresh();
  }

  const totalPlayers = teams.reduce((sum, team) => sum + team.playerCount, 0);
  const totalCoaches = teams.reduce((sum, team) => sum + team.coachCount, 0);

  const activeTeams = teams.filter((team) => team.status === "active").length;

  const search = query.trim().toLowerCase();
  const visibleTeams = teams.filter((team) =>
    (!statusFilter || team.status === statusFilter) &&
    (!search || `${team.name} ${team.ageGroup ?? "senior"}`.toLowerCase().includes(search)),
  );

  return (
    <div className="tb-page">
      <div className="tb-page__head">
        <div>
          <div className="tb-row" style={{ gap: "var(--d-space-sm)" }}>
            <h1>Teams &amp; Squads</h1>
          </div>
          <p>
            Organise your club, manage squad membership, and keep every team ready for the season.
          </p>
        </div>
        <div className="tb-dash-toolbar">
          {permissions.includes("members.view") && (
            <a className="tb-team-directory__link" href="/members">Member directory <ArrowUpRight size={16} aria-hidden /></a>
          )}
          {canManage && (
            <Button disabled={loading} onClick={() => setCreateOpen(true)}>
              <Plus size={20} aria-hidden="true" />
              Create Squad
            </Button>
          )}
        </div>
      </div>

      <section className="tb-kpis" aria-label="Team totals">
        <div className="tb-stat">
          <div className="tb-row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
            <div>
              <span className="tb-stat__label">Total Squads</span>
              <div className="tb-stat__value">{teams.length}</div>
            </div>
            <span className="tb-dash-kpiicon" aria-hidden="true">
              <Users size={20} />
            </span>
          </div>
          <p className="tb-stat__sub">{activeTeams} active squads</p>
        </div>
        <div className="tb-stat">
          <div className="tb-row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
            <div>
              <span className="tb-stat__label">Player assignments</span>
              <div className="tb-stat__value">{totalPlayers}</div>
            </div>
            <span className="tb-dash-kpiicon" aria-hidden="true">
              <UserCheck size={20} />
            </span>
          </div>
          <p className="tb-stat__sub">Across squad rosters</p>
        </div>
        <div className="tb-stat">
          <div className="tb-row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
            <div>
              <span className="tb-stat__label">Coach assignments</span>
              <div className="tb-stat__value">{totalCoaches}</div>
            </div>
            <span className="tb-dash-kpiicon" aria-hidden="true">
              <Volleyball size={20} />
            </span>
          </div>
          <p className="tb-stat__sub">Across squad rosters</p>
        </div>
      </section>

      {error && <Alert tone="warning" title="Teams could not be loaded">{error}</Alert>}

      <Card>
        <div className="tb-cardhead">
          <div>
            <h2>Squad directory</h2>
            <p className="tb-dash-caption">Every team registered in this club</p>
          </div>
          <Badge tone="slate">{visibleTeams.length} of {teams.length}</Badge>
        </div>
        <div className="tb-team-directory__filters">
          <TextInput id="squad-search" label="Search squads" type="search" value={query}
            placeholder="Find a team or age group" onChange={(event) => setQuery(event.target.value)} />
          <Select id="squad-status" label="Status" value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            options={[{ value: "", label: "All statuses" }, ...TEAM_STATUSES]} />
        </div>
        {loading ? (
          <p className="tb-auth__help" role="status">Loading teams…</p>
        ) : teams.length === 0 ? (
          <EmptyState
            title="No teams yet"
            description="Add your first squad to start assigning players and coaches."
          />
        ) : visibleTeams.length === 0 ? (
          <EmptyState title="No matching squads" description="Try another name or clear the status filter." />
        ) : (
          <div className="tb-team-grid">
            {visibleTeams.map((team) => (
              <article className="tb-team-card" key={team.id}>
                <div className="tb-team-card__head">
                  <span className="tb-team-card__mark" aria-hidden="true">
                    {clubLogoUrl ? <img src={clubLogoUrl} alt="" className="tb-team-card__logo" /> : team.name.trim().charAt(0).toUpperCase()}
                  </span>
                  <div className="tb-team-card__title">
                    <h3>{team.name}</h3>
                    <p>{team.ageGroup || "Senior"}</p>
                  </div>
                  <Badge tone={team.status === "active" ? "mint" : "slate"}>{team.status}</Badge>
                </div>
                <dl className="tb-team-card__stats">
                  <div>
                    <dt>Players</dt>
                    <dd>{team.playerCount}</dd>
                  </div>
                  <div>
                    <dt>Coaches</dt>
                    <dd>{team.coachCount}</dd>
                  </div>
                </dl>
                <Button variant="secondary" onClick={() => setSelected(team)}>
                  View squad <ArrowUpRight size={15} aria-hidden />
                </Button>
              </article>
            ))}
          </div>
        )}
      </Card>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Add a team">
        <form className="tb-club__form" onSubmit={createTeam}>
          <TextInput
            label="Team or squad name"
            id="new-team-name"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="e.g. First XI"
            required
          />
          <TextInput
            label="Age group"
            id="new-team-age"
            value={newAge}
            onChange={(e) => setNewAge(e.target.value)}
            placeholder="e.g. U15 (leave blank for senior)"
          />
          {createError && <Alert tone="warning" title="Could not add team">{createError}</Alert>}
          <div className="tb-team-modal__actions">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={createBusy} disabled={newName.trim().length < 2}>
              Add team
            </Button>
          </div>
        </form>
      </Modal>

      {selected && (
        <SquadDialog
          clubId={clubId}
          team={selected}
          canManage={canManage}
          onClose={() => setSelected(null)}
          onChanged={refresh}
        />
      )}
    </div>
  );
}

function SquadDialog({
  clubId,
  team,
  canManage,
  onClose,
  onChanged,
}: {
  clubId: string;
  team: TeamSummary;
  canManage: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [roster, setRoster] = React.useState<RosterEntry[]>([]);
  const [assignable, setAssignable] = React.useState<AssignableMember[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [reloadToken, setReloadToken] = React.useState(0);

  const [pickUserId, setPickUserId] = React.useState("");
  const [removeTarget, setRemoveTarget] = React.useState<RosterEntry | null>(null);
  const [assignmentFlow, setAssignmentFlow] = React.useState<"player" | "coach">("player");
  const [pickRole, setPickRole] = React.useState("player");
  const [selectedMembers, setSelectedMembers] = React.useState<Set<string>>(new Set());

  const [editName, setEditName] = React.useState(team.name);
  const [editAge, setEditAge] = React.useState(team.ageGroup ?? "");
  const [editStatus, setEditStatus] = React.useState(team.status);
  const [editBusy, setEditBusy] = React.useState(false);
  const [editError, setEditError] = React.useState<string | null>(null);
  const [editSaved, setEditSaved] = React.useState(false);

  const rosterForFlow = roster.filter((entry) =>
    assignmentFlow === "player" ? entry.membershipType === "player" : entry.membershipType !== "player",
  );
  const assignableForFlow = assignable.filter((member) =>
    assignmentFlow === "player" ? member.membershipType === "player" : member.membershipType !== "player",
  );
  const roleOptions = assignmentFlow === "player" ? PLAYER_SQUAD_ROLES : COACH_SQUAD_ROLES;

  React.useEffect(() => {
    setPickRole(assignmentFlow === "player" ? "player" : "coach");
    setPickUserId("");
    setSelectedMembers(new Set());
  }, [assignmentFlow]);

  React.useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    teamApi
      .detail(clubId, team.id)
      .then((result) => {
        if (controller.signal.aborted) return;
        if (!result.ok) {
          setError(message(result.error, "The squad could not be loaded."));
          return;
        }
        setRoster(result.data.roster);
        setAssignable(result.data.assignable);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [clubId, team.id, reloadToken]);

  async function addMember(e: React.FormEvent) {
    e.preventDefault();
    if (!pickUserId) return;
    setBusy(true);
    setError(null);
    const result = await teamApi.addMember(clubId, team.id, {
      userId: pickUserId,
      membershipType: pickRole,
    });
    setBusy(false);
    if (!result.ok) {
      setError(message(result.error, "That person could not be added to the squad."));
      return;
    }
    setPickUserId("");
    setReloadToken((n) => n + 1);
    onChanged();
  }

  async function addSelectedMembers() {
    if (!selectedMembers.size || busy) return;
    setBusy(true); setError(null);
    const results = await Promise.all([...selectedMembers].map((userId) => teamApi.addMember(clubId, team.id, { userId, membershipType: pickRole })));
    const failed = results.filter((result) => !result.ok).length;
    setBusy(false);
    if (failed) setError(`${failed} member${failed === 1 ? "" : "s"} could not be added.`);
    setSelectedMembers(new Set());
    setReloadToken((n) => n + 1);
    onChanged();
  }

  async function removeMember(userId: string) {
    setBusy(true);
    setError(null);
    const result = await teamApi.removeMember(clubId, team.id, userId);
    setBusy(false);
    if (!result.ok) {
      setError(message(result.error, "That person could not be removed from the squad."));
      return;
    }
    setRemoveTarget(null);
    setReloadToken((n) => n + 1);
    onChanged();
  }

  async function saveTeam(e: React.FormEvent) {
    e.preventDefault();
    setEditBusy(true);
    setEditError(null);
    setEditSaved(false);
    const result = await teamApi.update(clubId, team.id, {
      name: editName.trim(),
      ageGroup: editAge.trim() || null,
      status: editStatus,
    });
    setEditBusy(false);
    if (!result.ok) {
      setEditError(message(result.error, "That team could not be updated."));
      return;
    }
    setEditSaved(true);
    onChanged();
  }

  return (
    <Modal open onClose={onClose} title={`${team.name} — squad`}>
      {error && <Alert tone="warning" title="Something went wrong">{error}</Alert>}

      <Card>
        <div className="tb-cardhead">
          <div>
            <h2>{assignmentFlow === "player" ? "Players" : "Coaches"}</h2>
            <p className="tb-dash-caption">Manage this team&apos;s {assignmentFlow === "player" ? "players" : "coaches and support staff"} separately.</p>
          </div>
          <Badge tone="slate">{rosterForFlow.length} active</Badge>
        </div>
        <div className="tb-team-flow-tabs" role="tablist" aria-label="Team people">
          <button
            type="button"
            role="tab"
            aria-selected={assignmentFlow === "player"}
            className={assignmentFlow === "player" ? "tb-team-flow-tab tb-team-flow-tab--active" : "tb-team-flow-tab"}
            onClick={() => setAssignmentFlow("player")}
          >
            Players <span>{roster.filter((entry) => entry.membershipType === "player").length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={assignmentFlow === "coach"}
            className={assignmentFlow === "coach" ? "tb-team-flow-tab tb-team-flow-tab--active" : "tb-team-flow-tab"}
            onClick={() => setAssignmentFlow("coach")}
          >
            Coaches <span>{roster.filter((entry) => entry.membershipType !== "player").length}</span>
          </button>
        </div>
        {loading ? (
          <p className="tb-auth__help">Loading squad…</p>
        ) : rosterForFlow.length === 0 ? (
          <EmptyState
            title={`No ${assignmentFlow === "player" ? "players" : "coaches"} in this squad yet`}
            description="Use the matching assignment flow below to add active club members to this team."
          />
        ) : (
          <ul className="tb-list">
            {rosterForFlow.map((entry) => (
              <li key={entry.teamMembershipId} className="tb-list__item">
                <div className="tb-list__main">
                  <p className="tb-list__title">{entry.name}</p>
                  <p className="tb-list__sub">
                    {entry.membershipType}
                    {entry.jerseyNumber ? ` · #${entry.jerseyNumber}` : ""}
                  </p>
                </div>
                {canManage && (
                  <Button
                    variant="secondary"
                    onClick={() => setRemoveTarget(entry)}
                    disabled={busy}
                  >
                    Remove
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      {removeTarget && (
        <div className="tb-team-directory__confirm" role="group" aria-label="Confirm roster removal">
          <p>Remove <strong>{removeTarget.name}</strong> from this squad?</p>
          <Button variant="secondary" disabled={busy} onClick={() => setRemoveTarget(null)}>Keep member</Button>
          <Button loading={busy} onClick={() => void removeMember(removeTarget.userId)}>Remove member</Button>
        </div>
      )}

      {canManage && (
        <Card>
          <div className="tb-cardhead">
            <div>
              <h2>Add {assignmentFlow === "player" ? "players" : "coaches"}</h2>
              <p className="tb-dash-caption">Only active {assignmentFlow === "player" ? "player" : "staff"} memberships are shown.</p>
            </div>
            <Badge tone="slate">{assignableForFlow.length} available</Badge>
          </div>
          {assignableForFlow.length === 0 ? (
            <p className="tb-auth__help">
              No eligible {assignmentFlow === "player" ? "players" : "coaches"} are available. Add or approve them from the Members page first.
            </p>
          ) : (
            <form className="tb-club__form" onSubmit={addMember}>
              <div className="tb-club__grid">
                <Select
                  label={assignmentFlow === "player" ? "Player" : "Coach or staff member"}
                  id="squad-member"
                  value={pickUserId}
                  onChange={(e) => setPickUserId(e.target.value)}
                  options={[
                    { value: "", label: "Choose a member…" },
                    ...assignableForFlow.map((member) => ({
                      value: member.userId,
                      label: `${member.name} (${member.email})`,
                    })),
                  ]}
                />
                <Select
                  label="Squad role"
                  id="squad-role"
                  value={pickRole}
                  onChange={(e) => setPickRole(e.target.value)}
                  options={roleOptions}
                />
              </div>
              <Button type="submit" loading={busy} disabled={!pickUserId}>
                Add to squad
              </Button>
              <div className="tb-bulk-picker">
                <div className="tb-row" style={{ justifyContent: "space-between" }}>
                  <strong>Add several {assignmentFlow === "player" ? "players" : "coaches"} at once</strong>
                  <button type="button" className="tb-link" onClick={() => setSelectedMembers(new Set(assignableForFlow.map((member) => member.userId)))}>Select all</button>
                </div>
                {assignableForFlow.map((member) => <label key={member.userId} className="tb-role-option"><input type="checkbox" checked={selectedMembers.has(member.userId)} onChange={() => setSelectedMembers((previous) => { const next = new Set(previous); if (next.has(member.userId)) next.delete(member.userId); else next.add(member.userId); return next; })} /><span>{member.name} <small>({member.email})</small></span></label>)}
                <Button type="button" variant="secondary" loading={busy} disabled={!selectedMembers.size} onClick={() => void addSelectedMembers()}>Add selected ({selectedMembers.size})</Button>
              </div>
            </form>
          )}
        </Card>
      )}

      {canManage && (
        <Card>
          <div className="tb-cardhead">
            <h2>Team details</h2>
            {editSaved && <Badge tone="mint">Saved</Badge>}
          </div>
          <form className="tb-club__form" onSubmit={saveTeam}>
            <div className="tb-club__grid">
              <TextInput
                label="Team name"
                id="edit-team-name"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                required
              />
              <TextInput
                label="Age group"
                id="edit-team-age"
                value={editAge}
                onChange={(e) => setEditAge(e.target.value)}
              />
              <Select
                label="Status"
                id="edit-team-status"
                value={editStatus}
                onChange={(e) => setEditStatus(e.target.value)}
                options={TEAM_STATUSES}
              />
            </div>
            {editError && <Alert tone="warning" title="Could not save">{editError}</Alert>}
            <Button type="submit" loading={editBusy} disabled={editName.trim().length < 2}>
              Save team
            </Button>
          </form>
        </Card>
      )}
    </Modal>
  );
}
