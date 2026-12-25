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
  teamAvailabilityApi,
  teamApi,
  trainingApi,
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

type TeamsView = "dashboard" | "manage" | "availability" | "training";
const TEAMS_VIEWS: Array<{ id: TeamsView; label: string; description: string }> = [
  { id: "dashboard", label: "Dashboard", description: "Club teams overview" },
  { id: "manage", label: "Manage sections", description: "Organise teams and visibility" },
  { id: "availability", label: "Availability", description: "See player responses" },
  { id: "training", label: "Training", description: "Plan team sessions" },
];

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
  initialView = "dashboard",
}: {
  clubId: string;
  permissions: string[];
  clubLogoUrl?: string | null;
  initialView?: string;
}) {
  const canManage = permissions.includes("teams.manage");
  const [activeView, setActiveView] = React.useState<TeamsView>(TEAMS_VIEWS.some((view) => view.id === initialView) ? initialView as TeamsView : "dashboard");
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

  function changeView(next: TeamsView) {
    setActiveView(next);
    window.history.replaceState(null, "", `/teams?view=${next}`);
  }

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

      <nav className="tb-teams-view-tabs" aria-label="Teams workspace sections">
        {TEAMS_VIEWS.map((view) => (
          <button key={view.id} type="button" className={activeView === view.id ? "tb-teams-view-tab tb-teams-view-tab--active" : "tb-teams-view-tab"} onClick={() => changeView(view.id)}>
            <strong>{view.label}</strong><small>{view.description}</small>
          </button>
        ))}
      </nav>

      {activeView === "dashboard" ? <>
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
                <div className="tb-team-card__actions">
                  <a className="tb-btn tb-btn--secondary tb-btn--md" href={`/teams/${encodeURIComponent(team.id)}`}>Team dashboard <ArrowUpRight size={15} aria-hidden /></a>
                  <Button variant="secondary" onClick={() => setSelected(team)}>Manage roster</Button>
                </div>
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
      </> : <TeamsSectionPanel
        view={activeView}
        clubId={clubId}
        teams={teams}
        canManage={canManage}
        onCreate={() => setCreateOpen(true)}
        onRefresh={refresh}
      />}
    </div>
  );
}

function TeamsSectionPanel({ view, clubId, teams, canManage, onCreate, onRefresh }: { view: Exclude<TeamsView, "dashboard">; clubId: string; teams: TeamSummary[]; canManage: boolean; onCreate: () => void; onRefresh: () => void }) {
  if (view === "manage") return <ManageSectionsPanel clubId={clubId} teams={teams} canManage={canManage} onCreate={onCreate} onRefresh={onRefresh} />;
  if (view === "training") return <TrainingPanel clubId={clubId} teams={teams} canManage={canManage} />;
  return <AvailabilityPanel clubId={clubId} teams={teams} />;
}

function ManageSectionsPanel({ clubId, teams, canManage, onCreate, onRefresh }: { clubId: string; teams: TeamSummary[]; canManage: boolean; onCreate: () => void; onRefresh: () => void }) {
  const sections = Array.from(new Set(teams.map((team) => team.ageGroup?.trim() || "Senior")));
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  async function toggle(team: TeamSummary) {
    if (!canManage) return;
    setBusyId(team.id); setError(null);
    const result = await teamApi.update(clubId, team.id, { status: team.status === "active" ? "inactive" : "active" });
    setBusyId(null);
    if (!result.ok) setError(message(result.error, "The team visibility could not be changed.")); else onRefresh();
  }
  return <>
    <Card><div className="tb-cardhead"><div><h2>Manage sections</h2><p className="tb-dash-caption">Organise teams into age-group sections and decide which squads are shown to members and visitors.</p></div>{canManage && <Button onClick={onCreate}><Plus size={17} aria-hidden /> Add team</Button>}</div>{error && <Alert tone="warning" title="Section update">{error}</Alert>}{teams.length === 0 ? <EmptyState title="No sections yet" description="Create a team to start organising your club sections." /> : sections.map((section) => <div className="tb-team-section" key={section}><div className="tb-team-section__head"><div><h3>{section}</h3><p>{teams.filter((team) => (team.ageGroup?.trim() || "Senior") === section).length} team(s)</p></div><span className="tb-team-section__handle" aria-hidden>⋮⋮</span></div>{teams.filter((team) => (team.ageGroup?.trim() || "Senior") === section).map((team) => <div className="tb-team-organise-row" key={team.id}><span className="tb-team-section__handle" aria-hidden>⠿</span><div className="tb-team-organise-row__main"><strong>{team.name}</strong><small>{team.playerCount} players · {team.coachCount} coaches</small></div><span className={team.status === "active" ? "tb-team-showing" : "tb-team-hidden"}>{team.status === "active" ? "Showing" : "Hidden"}</span>{canManage && <button type="button" className="tb-switch" aria-label={`${team.status === "active" ? "Hide" : "Show"} ${team.name}`} aria-pressed={team.status === "active"} disabled={busyId === team.id} onClick={() => void toggle(team)}><span /></button>}<a className="tb-link" href={`/teams/${encodeURIComponent(team.id)}`}>Open team →</a></div>)}</div>)}</Card>
    <Card><div className="tb-cardhead"><div><h2>Team configuration</h2><p className="tb-dash-caption">Each team dashboard includes roster, fixtures, training, PlayCricket, website and export tools.</p></div><Badge tone="mint">End-to-end</Badge></div><div className="tb-team-config-grid"><a href="/members"><strong>Members</strong><span>Invite and approve people before assigning them to teams.</span></a><a href="/settings?section=integrations"><strong>PlayCricket</strong><span>Connect the club account once; import from any team dashboard.</span></a><a href="/fixtures"><strong>Fixtures</strong><span>Schedule, score and review all team matches.</span></a><a href="/calendar"><strong>Training</strong><span>Plan sessions and keep attendance-ready records.</span></a></div></Card>
  </>;
}

function AvailabilityPanel({ clubId, teams }: { clubId: string; teams: TeamSummary[] }) {
  const [teamId, setTeamId] = React.useState(teams[0]?.id ?? "");
  const [data, setData] = React.useState<{ players: Array<{ userId: string; name: string }>; fixtures: Array<{ id: string; title: string; scheduledAt: string | null; responses: Array<{ userId: string; response: string }> }> } | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  React.useEffect(() => { if (!teamId && teams[0]) setTeamId(teams[0].id); }, [teamId, teams]);
  React.useEffect(() => { if (!teamId) return; teamAvailabilityApi.list(clubId, teamId).then((result) => result.ok ? setData(result.data) : setError("Availability could not be loaded.")); }, [clubId, teamId]);
  const summary = data ? data.fixtures.reduce((acc, fixture) => { fixture.responses.forEach((response) => { acc[response.response] = (acc[response.response] ?? 0) + 1; }); return acc; }, {} as Record<string, number>) : {};
  return <Card><div className="tb-cardhead"><div><h2>Availability</h2><p className="tb-dash-caption">Review upcoming fixture responses for a selected team.</p></div><Select id="teams-availability-team" label="Team" value={teamId} onChange={(event) => setTeamId(event.target.value)} options={teams.map((team) => ({ value: team.id, label: team.name }))} /></div>{error && <Alert tone="warning" title="Availability">{error}</Alert>}{!teams.length ? <EmptyState title="No teams yet" description="Create a team before collecting availability." /> : !data ? <p className="tb-auth__help">Loading availability…</p> : <><div className="tb-team-response-summary"><span><strong>{summary.available ?? 0}</strong> Available</span><span><strong>{summary.tentative ?? 0}</strong> Maybe</span><span><strong>{summary.unavailable ?? 0}</strong> Unavailable</span><span><strong>{summary.pending ?? 0}</strong> Pending</span></div>{data.fixtures.length === 0 ? <EmptyState title="No fixtures yet" description="Schedule a fixture to start collecting responses." /> : data.fixtures.map((fixture) => <div className="tb-team-availability-fixture" key={fixture.id}><div><strong>{fixture.title}</strong><small>{fixture.scheduledAt ? new Date(fixture.scheduledAt).toLocaleString("en-GB") : "Date to be confirmed"}</small></div><div className="tb-team-availability-dots">{data.players.map((player) => { const response = fixture.responses.find((item) => item.userId === player.userId)?.response ?? "pending"; return <span key={player.userId} title={`${player.name}: ${response}`} className={`tb-availability-dot tb-availability-dot--${response}`} />; })}</div></div>)}</>}</Card>;
}

function TrainingPanel({ clubId, teams, canManage }: { clubId: string; teams: TeamSummary[]; canManage: boolean }) {
  const [teamId, setTeamId] = React.useState(teams[0]?.id ?? "");
  const [sessions, setSessions] = React.useState<Array<{ id: string; title: string; startsAt: string; endsAt: string | null; sessionStatus: string }>>([]);
  const [error, setError] = React.useState<string | null>(null);
  React.useEffect(() => { if (!teamId && teams[0]) setTeamId(teams[0].id); }, [teamId, teams]);
  React.useEffect(() => { trainingApi.list(clubId, teamId || undefined).then((result) => result.ok ? setSessions(result.data.sessions) : setError("Training sessions could not be loaded.")); }, [clubId, teamId]);
  return <><Card><div className="tb-cardhead"><div><h2>Training</h2><p className="tb-dash-caption">Keep each team&apos;s training schedule aligned with the club calendar.</p></div><div className="tb-team-panel-actions"><Select id="teams-training-team" label="Team" value={teamId} onChange={(event) => setTeamId(event.target.value)} options={[{ value: "", label: "All teams" }, ...teams.map((team) => ({ value: team.id, label: team.name }))]} /><a className="tb-btn tb-btn--secondary tb-btn--md" href="/calendar">Open calendar <ArrowUpRight size={16} aria-hidden /></a></div></div>{error && <Alert tone="warning" title="Training">{error}</Alert>}{sessions.length === 0 ? <EmptyState title="No training sessions yet" description="Use Calendar & training to add a session for a team." /> : <ul className="tb-list">{sessions.map((session) => <li className="tb-list__item" key={session.id}><div className="tb-list__main"><p className="tb-list__title">{session.title}</p><p className="tb-list__sub">{new Date(session.startsAt).toLocaleString("en-GB")}{session.endsAt ? ` – ${new Date(session.endsAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}` : ""}</p></div><Badge tone={session.sessionStatus === "scheduled" ? "mint" : "slate"}>{session.sessionStatus}</Badge></li>)}</ul>}{canManage && <p className="tb-auth__help">Create sessions from <a className="tb-link" href="/calendar">Calendar &amp; training</a>; the team selection is already wired to this view.</p>}</Card></>;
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
