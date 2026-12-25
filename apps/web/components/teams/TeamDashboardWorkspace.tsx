"use client";

import * as React from "react";
import { Alert, Badge, Button, Card, EmptyState, Select, TextInput, Textarea } from "@teambaze/ui";
import { ArrowLeft, ArrowUpRight, CalendarDays, Download, ExternalLink, Link2, Settings2, Users, WandSparkles } from "lucide-react";
import { fixtureApi, teamApi, teamAvailabilityApi, teamExportApi, trainingApi, type Fixture, type RosterEntry, type TeamSummary, type TrainingSessionSummary } from "../../lib/club-ops-api";
import "./teams.css";

type TeamTab = "dashboard" | "team" | "league" | "competitions" | "officials" | "homepage" | "settings" | "social" | "notifications";
const TEAM_TABS: Array<{ id: TeamTab; label: string }> = [
  { id: "dashboard", label: "Dashboard" },
  { id: "team", label: "The team" },
  { id: "league", label: "League table" },
  { id: "competitions", label: "Competitions" },
  { id: "officials", label: "Officials" },
  { id: "homepage", label: "Homepage" },
  { id: "settings", label: "Settings" },
  { id: "social", label: "Social settings" },
  { id: "notifications", label: "Notifications" },
];

function apiMessage(error: string | undefined, fallback: string) {
  return error === "provider_unconfigured" ? "Connect PlayCricket in Settings → Integrations first." : error === "forbidden" ? "Your role does not allow this change." : fallback;
}

function dateLabel(value: string | null | undefined) {
  if (!value) return "Not scheduled";
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function TeamTabNav({ active, onChange }: { active: TeamTab; onChange: (tab: TeamTab) => void }) {
  return (
    <nav className="tb-team-detail-tabs" aria-label="Team workspace sections">
      {TEAM_TABS.map((tab) => (
        <button key={tab.id} type="button" className={active === tab.id ? "tb-team-detail-tab tb-team-detail-tab--active" : "tb-team-detail-tab"} onClick={() => onChange(tab.id)}>
          {tab.label}
        </button>
      ))}
    </nav>
  );
}

export function TeamDashboardWorkspace({ clubId, teamId, permissions, initialTab = "dashboard" }: { clubId: string; teamId: string; permissions: string[]; initialTab?: string }) {
  const canManage = permissions.includes("teams.manage");
  const canImport = permissions.includes("club.manage") && permissions.includes("fixtures.manage");
  const [tab, setTab] = React.useState<TeamTab>(TEAM_TABS.some((item) => item.id === initialTab) ? initialTab as TeamTab : "dashboard");
  const [team, setTeam] = React.useState<TeamSummary | null>(null);
  const [roster, setRoster] = React.useState<RosterEntry[]>([]);
  const [fixtures, setFixtures] = React.useState<Fixture[]>([]);
  const [training, setTraining] = React.useState<TrainingSessionSummary[]>([]);
  const [availability, setAvailability] = React.useState<{ players: Array<{ userId: string; name: string; email: string }>; fixtures: Array<{ id: string; title: string; scheduledAt: string | null; status: string; responses: Array<{ userId: string; response: string }> }> }>({ players: [], fixtures: [] });
  const [playCricket, setPlayCricket] = React.useState<boolean | null>(null);
  const [seasons, setSeasons] = React.useState<Array<{ id: string; name: string }>>([]);
  const [seasonId, setSeasonId] = React.useState("");
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  const [editName, setEditName] = React.useState("");
  const [editAge, setEditAge] = React.useState("");
  const [editDescription, setEditDescription] = React.useState("");
  const [editStatus, setEditStatus] = React.useState("active");

  const load = React.useCallback(async () => {
    setLoading(true); setError(null);
    const [teamsResult, detailResult, fixturesResult, trainingResult, availabilityResult, integrationResult, seasonsResult] = await Promise.all([
      teamApi.list(clubId), teamApi.detail(clubId, teamId), fixtureApi.list(clubId), trainingApi.list(clubId, teamId), teamAvailabilityApi.list(clubId, teamId),
      fetch(`/api/clubs/${clubId}/integrations`).then((response) => response.json()).catch(() => null),
      fetch(`/api/clubs/${clubId}/seasons`).then((response) => response.json()).catch(() => null),
    ]);
    if (!teamsResult.ok) { setError(apiMessage(teamsResult.error, "The team could not be loaded.")); setLoading(false); return; }
    const found = teamsResult.data.teams.find((item) => item.id === teamId) ?? null;
    if (!found) { setError("That team could not be found in this club."); setLoading(false); return; }
    setTeam(found); setEditName(found.name); setEditAge(found.ageGroup ?? ""); setEditDescription(found.description ?? ""); setEditStatus(found.status);
    if (detailResult.ok) { setRoster(detailResult.data.roster); }
    if (fixturesResult.ok) setFixtures(fixturesResult.data.fixtures.filter((fixture) => fixture.homeTeamId === teamId || fixture.awayTeamId === teamId));
    if (trainingResult.ok) setTraining(trainingResult.data.sessions);
    if (availabilityResult.ok) setAvailability({ players: availabilityResult.data.players, fixtures: availabilityResult.data.fixtures });
    setPlayCricket(Boolean(integrationResult?.connections?.playcricket?.hasSecret));
    const availableSeasons = Array.isArray(seasonsResult?.seasons) ? seasonsResult.seasons.map((item: { id: string; name: string }) => ({ id: item.id, name: item.name })) : [];
    setSeasons(availableSeasons); setSeasonId((current) => current || availableSeasons[0]?.id || "");
    setLoading(false);
  }, [clubId, teamId]);

  React.useEffect(() => { void load(); }, [load]);

  function changeTab(next: TeamTab) {
    setTab(next);
    window.history.replaceState(null, "", `/teams/${encodeURIComponent(teamId)}?tab=${next}`);
  }

  async function saveTeam(event: React.FormEvent) {
    event.preventDefault(); if (!canManage || !editName.trim()) return;
    setBusy(true); setError(null); setNotice(null);
    const result = await teamApi.update(clubId, teamId, { name: editName.trim(), ageGroup: editAge.trim() || null, status: editStatus, description: editDescription.trim() || null });
    setBusy(false);
    if (!result.ok) { setError(apiMessage(result.error, "The team could not be saved.")); return; }
    setNotice("Team details saved."); await load();
  }

  async function importPlayCricket() {
    if (!seasonId || busy) return;
    setBusy(true); setError(null); setNotice(null);
    const result = await fixtureApi.importPlayCricketSeason(clubId, seasonId);
    setBusy(false);
    if (!result.ok) { setError(apiMessage(result.error, "PlayCricket could not be imported.")); return; }
    setNotice(`PlayCricket import complete: ${result.data.imported} imported, ${result.data.skipped} skipped.`); await load();
  }

  const availableCount = availability.fixtures.reduce((sum, fixture) => sum + fixture.responses.filter((item) => item.response === "available").length, 0);
  const pendingCount = availability.fixtures.reduce((sum, fixture) => sum + fixture.responses.filter((item) => item.response === "pending").length, 0);

  if (loading && !team) return <div className="tb-page"><p className="tb-auth__help" role="status">Loading team workspace…</p></div>;
  if (!team) return <div className="tb-page"><Alert tone="warning" title="Team unavailable">{error ?? "This team is not available."}</Alert></div>;

  return (
    <div className="tb-page tb-team-detail">
      <div className="tb-page__head">
        <div>
          <a className="tb-link tb-team-back" href="/teams"><ArrowLeft size={16} aria-hidden /> Teams</a>
          <div className="tb-row" style={{ gap: "var(--d-space-sm)" }}><h1>{team.name}</h1><Badge tone={team.status === "active" ? "mint" : "slate"}>{team.status}</Badge></div>
          <p>{team.ageGroup || "Senior"} · Configure this team from roster to fixtures, training and public profile.</p>
        </div>
        <div className="tb-dash-toolbar">
          {canManage ? <><a className="tb-btn tb-btn--secondary tb-btn--md" href={teamExportApi.downloadUrl(clubId, teamId, "csv")}><Download size={16} aria-hidden /> Export team data</a><a className="tb-btn tb-btn--secondary tb-btn--md" href={teamExportApi.downloadUrl(clubId, teamId, "json")}><Download size={16} aria-hidden /> JSON</a></> : <span className="tb-dash-caption">Exports are available to team managers and club administrators.</span>}
        </div>
      </div>

      <TeamTabNav active={tab} onChange={changeTab} />
      {error && <Alert tone="warning" title="Team workspace">{error}</Alert>}
      {notice && <Alert tone="success" title="Team workspace">{notice}</Alert>}

      {tab === "dashboard" && <>
        <section className="tb-kpis" aria-label="Team totals">
          <div className="tb-stat"><span className="tb-stat__label">Players</span><div className="tb-stat__value">{team.playerCount}</div><p className="tb-stat__sub">Active roster assignments</p></div>
          <div className="tb-stat"><span className="tb-stat__label">Fixtures</span><div className="tb-stat__value">{fixtures.length}</div><p className="tb-stat__sub">Imported or scheduled</p></div>
          <div className="tb-stat"><span className="tb-stat__label">Training</span><div className="tb-stat__value">{training.length}</div><p className="tb-stat__sub">Sessions on the club calendar</p></div>
          <div className="tb-stat"><span className="tb-stat__label">Availability</span><div className="tb-stat__value">{availableCount}</div><p className="tb-stat__sub">{pendingCount} responses pending</p></div>
        </section>

        <div className="tb-team-detail-grid">
          <Card><div className="tb-cardhead"><div><h2>Team setup</h2><p className="tb-dash-caption">Configure the full team journey from one place.</p></div><Settings2 size={19} aria-hidden /></div>
            <ul className="tb-team-checklist">
              <li><span className={roster.length ? "tb-team-check tb-team-check--done" : "tb-team-check"}>{roster.length ? "✓" : "1"}</span><div><strong>Build the roster</strong><p>Assign players, coaches and team staff.</p></div><button type="button" className="tb-link" onClick={() => changeTab("team")}>Manage team →</button></li>
              <li><span className={fixtures.length ? "tb-team-check tb-team-check--done" : "tb-team-check"}>{fixtures.length ? "✓" : "2"}</span><div><strong>Schedule fixtures</strong><p>Use PlayCricket import or add fixtures manually.</p></div><a className="tb-link" href="/fixtures">Open fixtures →</a></li>
              <li><span className={training.length ? "tb-team-check tb-team-check--done" : "tb-team-check"}>{training.length ? "✓" : "3"}</span><div><strong>Plan training</strong><p>Keep sessions and attendance in one calendar.</p></div><a className="tb-link" href="/calendar">Open training →</a></li>
              <li><span className="tb-team-check">4</span><div><strong>Publish your team</strong><p>Make the squad visible on your public club website.</p></div><button type="button" className="tb-link" onClick={() => changeTab("homepage")}>Configure homepage →</button></li>
            </ul>
          </Card>
          <Card><div className="tb-cardhead"><div><h2>PlayCricket</h2><p className="tb-dash-caption">Bring fixtures and results into TeamBaze.</p></div><Badge tone={playCricket ? "mint" : "slate"}>{playCricket ? "Connected" : "Not connected"}</Badge></div>
            {playCricket ? <><p className="tb-auth__help">Import the club&apos;s PlayCricket season. TeamBaze matches the imported fixtures to this team and keeps linked scorecards available.</p><div className="tb-club__grid"><Select id="team-playcricket-season" label="Season" value={seasonId} onChange={(event) => setSeasonId(event.target.value)} options={seasons.length ? seasons.map((season) => ({ value: season.id, label: season.name })) : [{ value: "", label: "No seasons configured" }]} /><div className="tb-team-inline-action"><Button onClick={() => void importPlayCricket()} loading={busy} disabled={!canImport || !seasonId}>Import fixtures</Button><small>{canImport ? "Read-only import; existing TeamBaze data is preserved." : "Ask a club administrator to import fixtures."}</small></div></div></> : <><p className="tb-auth__help">Connect the club&apos;s PlayCricket API key and club ID to unlock fixture and result import.</p><a className="tb-btn tb-btn--secondary tb-btn--md" href="/settings?section=integrations"><Link2 size={16} aria-hidden /> Open integrations</a></>}
          </Card>
        </div>
        <Card><div className="tb-cardhead"><div><h2>Upcoming team activity</h2><p className="tb-dash-caption">The next fixtures and training sessions already recorded for this squad.</p></div><CalendarDays size={19} aria-hidden /></div>
          {[...fixtures.filter((fixture) => fixture.scheduledAt).map((fixture) => ({ id: fixture.id, title: `${fixture.homeTeamName ?? "Team"} vs ${fixture.awayTeamName ?? fixture.opponentName ?? "Opponent"}`, date: fixture.scheduledAt, kind: "Fixture" })), ...training.map((session) => ({ id: session.id, title: session.title, date: session.startsAt, kind: "Training" }))].sort((a, b) => new Date(a.date ?? 0).getTime() - new Date(b.date ?? 0).getTime()).slice(0, 6).map((item) => <div className="tb-dash-row" key={`${item.kind}-${item.id}`}><div className="tb-dash-row__main"><div className="tb-dash-datepill"><span className="tb-dash-datepill__dow">{item.kind}</span><span className="tb-dash-datepill__day">{item.date ? new Date(item.date).getDate() : "—"}</span></div><div className="tb-dash-row__body"><strong>{item.title}</strong><span>{dateLabel(item.date)}</span></div></div></div>)}
          {!fixtures.length && !training.length && <EmptyState title="No activity yet" description="Schedule a fixture or training session to see it here." />}
        </Card>
      </>}

      {tab === "team" && <TeamRosterPanel roster={roster} canManage={canManage} />}
      {tab === "settings" && <Card><div className="tb-cardhead"><div><h2>Team settings</h2><p className="tb-dash-caption">Keep the team identity, age group and public description current.</p></div><Settings2 size={19} aria-hidden /></div><form className="tb-club__form" onSubmit={saveTeam}><div className="tb-club__grid"><TextInput id="team-detail-name" label="Team name" value={editName} onChange={(event) => setEditName(event.target.value)} required /><TextInput id="team-detail-age" label="Age group" value={editAge} onChange={(event) => setEditAge(event.target.value)} placeholder="e.g. U15" /><Select id="team-detail-status" label="Status" value={editStatus} onChange={(event) => setEditStatus(event.target.value)} options={[{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }, { value: "archived", label: "Archived" }]} /></div><Textarea id="team-detail-description" label="Team description" value={editDescription} onChange={(event) => setEditDescription(event.target.value)} rows={5} placeholder="What should members and visitors know about this team?" /><Button type="submit" loading={busy} disabled={!canManage || editName.trim().length < 2}>{canManage ? "Save team settings" : "Team settings are read-only"}</Button></form></Card>}
      {tab === "homepage" && <TeamFeaturePanel title="Team homepage" body="Use the website builder to publish this team through the club site. Your live teams list and team links are already available as page blocks." href="/website?focus=content&section=homepage" action="Open website builder" />}
      {tab === "league" && <TeamFeaturePanel title="League table" body="League standings will appear here when this team is entered into a competition. Existing seasons and competition records remain available in the club workspace." href="/seasons" action="Open seasons" />}
      {tab === "competitions" && <TeamFeaturePanel title="Competitions" body="Enter this team into a season or competition, then schedule its fixtures and import PlayCricket results from the team dashboard." href="/seasons" action="Manage competitions" />}
      {tab === "officials" && <TeamFeaturePanel title="Officials" body="Team officials are managed as coach, manager, scorer or volunteer assignments in the roster. Add them from The team." onAction={() => changeTab("team")} action="Manage officials" />}
      {tab === "social" && <TeamFeaturePanel title="Social settings" body="Keep the team profile focused on club-managed information. Social links can be added to the club website header and page blocks." href="/website?focus=design" action="Open website design" />}
      {tab === "notifications" && <TeamFeaturePanel title="Notifications" body="Team communications and scheduled updates are handled through the club communications workspace. No notification preferences are invented here." href="/communications" action="Open communications" />}
    </div>
  );
}

function TeamRosterPanel({ roster, canManage }: { roster: RosterEntry[]; canManage: boolean }) {
  return <Card><div className="tb-cardhead"><div><h2>The team</h2><p className="tb-dash-caption">Players, coaches and support staff assigned to this squad.</p></div><Badge tone="slate">{roster.length} members</Badge></div>{roster.length ? <ul className="tb-list">{roster.map((member) => <li className="tb-list__item" key={member.teamMembershipId}><div className="tb-list__main"><p className="tb-list__title">{member.name}</p><p className="tb-list__sub">{member.membershipType} · {member.email}{member.jerseyNumber ? ` · #${member.jerseyNumber}` : ""}</p></div><Badge tone="slate">Active</Badge></li>)}</ul> : <EmptyState title="No team members yet" description="Add players and staff from the club Teams page." />}<div className="tb-team-panel-actions"><a className="tb-btn tb-btn--secondary tb-btn--md" href="/members"><Users size={16} aria-hidden /> Open members</a>{canManage && <a className="tb-btn tb-btn--secondary tb-btn--md" href="/teams"><ArrowUpRight size={16} aria-hidden /> Manage roster</a>}</div></Card>;
}

function TeamFeaturePanel({ title, body, href, action, onAction }: { title: string; body: string; href?: string; action: string; onAction?: () => void }) {
  return <Card><div className="tb-team-feature"><WandSparkles size={28} aria-hidden /><div><h2>{title}</h2><p>{body}</p>{href ? <a className="tb-btn tb-btn--secondary tb-btn--md" href={href}>{action} <ExternalLink size={15} aria-hidden /></a> : <Button onClick={onAction}>{action}</Button>}</div></div></Card>;
}
