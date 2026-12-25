"use client";

import * as React from "react";
import { Alert, Badge, Button, Card, EmptyState, Textarea, TextInput } from "@teambaze/ui";
import { ArrowRight, CheckCircle2, Download, FileSpreadsheet, Plus, RefreshCw, ShieldAlert, Users, X } from "lucide-react";
import { memberApi, type Member } from "../../lib/member-api";
import { membershipApi, type MembershipField, type MembershipGroup, type MembershipSettings } from "../../lib/membership-api";
import { teamApi, type TeamSummary } from "../../lib/club-ops-api";
import { errorMessage, memberName, statusTone, typeLabel } from "../../lib/member-ui";
import { MembersWorkspace } from "./MembersWorkspace";
import { ImportMembersDialog } from "./ImportMembersDialog";
import { GuardiansPanel } from "./GuardiansPanel";
import "./members.css";

export type MembershipView = "dashboard" | "database" | "requests" | "fields" | "registration" | "groups" | "teams" | "import" | "export" | "conflicts";

const VIEW_ITEMS: Array<{ id: MembershipView; label: string; description: string }> = [
  { id: "dashboard", label: "Dashboard", description: "Membership overview" },
  { id: "database", label: "Memberships database", description: "Members and roles" },
  { id: "requests", label: "Membership requests", description: "Applications to review" },
  { id: "fields", label: "Fields", description: "Member information" },
  { id: "registration", label: "Registration form", description: "Joining experience" },
  { id: "groups", label: "Member groups", description: "Organise members" },
  { id: "teams", label: "Teams", description: "Squad assignments" },
  { id: "import", label: "Import", description: "Bring in a CSV" },
  { id: "export", label: "Export", description: "Download your data" },
  { id: "conflicts", label: "Membership conflicts", description: "Resolve duplicates" },
];

function isView(value: string | undefined): value is MembershipView {
  return VIEW_ITEMS.some((item) => item.id === value);
}

async function listMembers(clubId: string): Promise<Member[]> {
  const result = await memberApi.list(clubId, { limit: 100, offset: 0 });
  return result.ok ? result.data.members : [];
}

function MemberNav({ view, onChange }: { view: MembershipView; onChange: (view: MembershipView) => void }) {
  return (
    <nav className="tb-membership-nav" aria-label="Membership workspace sections">
      {VIEW_ITEMS.map((item) => (
        <button key={item.id} type="button" className={view === item.id ? "tb-membership-nav__item tb-membership-nav__item--active" : "tb-membership-nav__item"} onClick={() => onChange(item.id)}>
          <span>{item.label}</span>
          <small>{item.description}</small>
          {view === item.id && <ArrowRight size={16} aria-hidden="true" />}
        </button>
      ))}
    </nav>
  );
}

function Stat({ label, value, detail, tone = "default" }: { label: string; value: number | string; detail: string; tone?: "default" | "mint" | "warning" | "danger" }) {
  return <div className={`tb-membership-stat tb-membership-stat--${tone}`}><span>{label}</span><strong>{value}</strong><small>{detail}</small></div>;
}

function useMembershipData(clubId: string) {
  const [members, setMembers] = React.useState<Member[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [reload, setReload] = React.useState(0);
  React.useEffect(() => {
    let cancelled = false;
    setLoading(true);
    listMembers(clubId).then((value) => { if (!cancelled) setMembers(value); }).catch(() => { if (!cancelled) setError("Members could not be loaded."); }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [clubId, reload]);
  return { members, loading, error, refresh: () => setReload((value) => value + 1) };
}

function DashboardPanel({ clubId, onNavigate }: { clubId: string; onNavigate: (view: MembershipView) => void }) {
  const { members, loading, error, refresh } = useMembershipData(clubId);
  const total = members.length;
  const active = members.filter((member) => member.status === "active").length;
  const pending = members.filter((member) => member.status === "pending").length;
  const suspended = members.filter((member) => member.status === "suspended").length;
  const registered = members.filter((member) => Boolean(member.user.email)).length;
  const months = React.useMemo(() => {
    const now = new Date();
    return Array.from({ length: 12 }, (_, index) => {
      const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (11 - index), 1));
      const next = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1));
      const count = members.filter((member) => {
        const created = new Date(member.createdAt);
        return created >= date && created < next;
      }).length;
      return { label: date.toLocaleDateString("en-GB", { month: "short" }), count };
    });
  }, [members]);
  const max = Math.max(1, ...months.map((month) => month.count));

  return <div className="tb-membership-panel">
    <div className="tb-membership-panel__head"><div><h2>Membership dashboard</h2><p>See how your membership is growing, who has joined, and what needs attention.</p></div><Button onClick={() => onNavigate("database")}><Users size={18} />View database</Button></div>
    {error && <Alert tone="danger" title="Membership data unavailable">{error}<Button variant="secondary" onClick={refresh}>Try again</Button></Alert>}
    {loading ? <p className="tb-membership-muted">Loading membership summary…</p> : <>
      <div className="tb-membership-stats"><Stat label="Total members" value={total} detail={`${active} active`} /><Stat label="Active" value={active} detail={`${total ? Math.round((active / total) * 100) : 0}% of membership`} tone="mint" /><Stat label="Pending requests" value={pending} detail="Awaiting review" tone="warning" /><Stat label="Suspended" value={suspended} detail="Need follow-up" tone="danger" /></div>
      <div className="tb-membership-dashboard-grid">
        <Card className="tb-membership-chart-card"><div className="tb-cardhead"><div><h3>Members over time</h3><p className="tb-membership-muted">New memberships created in the last 12 months.</p></div><Badge tone="slate">Live data</Badge></div><div className="tb-membership-chart" aria-label="Members over time chart">{months.map((month) => <div className="tb-membership-chart__item" key={`${month.label}-${month.count}`}><div className="tb-membership-chart__bar" style={{ height: `${Math.max(8, (month.count / max) * 100)}%` }}><span>{month.count}</span></div><small>{month.label}</small></div>)}</div></Card>
        <Card><div className="tb-cardhead"><h3>Members today</h3><Badge tone="mint">{active} active</Badge></div><dl className="tb-membership-dl"><div><dt>Registered / not registered</dt><dd>{registered} / {Math.max(0, total - registered)}</dd></div><div><dt>Players</dt><dd>{members.filter((m) => m.type === "player").length}</dd></div><div><dt>Coaches and staff</dt><dd>{members.filter((m) => m.type === "staff" || m.roles.includes("coach")).length}</dd></div><div><dt>Parents / guardians</dt><dd>{members.filter((m) => m.type === "parent").length}</dd></div></dl></Card>
      </div>
      <div className="tb-membership-dashboard-grid"><Card><div className="tb-cardhead"><h3>Quick actions</h3></div><div className="tb-membership-action-grid"><button onClick={() => onNavigate("requests")}><span>Review requests</span><strong>{pending}</strong><small>Pending memberships</small></button><button onClick={() => onNavigate("import")}><span>Import members</span><strong>CSV</strong><small>Bulk upload from a spreadsheet</small></button><button onClick={() => onNavigate("export")}><span>Export database</span><strong>↓</strong><small>Download a copy of your data</small></button><button onClick={() => onNavigate("conflicts")}><span>Check conflicts</span><strong>!</strong><small>Find duplicate records</small></button></div></Card><Card><div className="tb-cardhead"><h3>Recent members</h3><button className="tb-membership-link" onClick={() => onNavigate("database")}>See all <ArrowRight size={15} /></button></div>{members.slice(0, 5).map((member) => <div className="tb-membership-mini-row" key={member.membershipId}><span className="tb-member-avatar" aria-hidden="true">{memberName(member).slice(0, 1).toUpperCase()}</span><span><strong>{memberName(member)}</strong><small>{typeLabel(member.type)} · {member.membershipNumber}</small></span><Badge tone={statusTone(member.status)}>{member.status}</Badge></div>)}{members.length === 0 && <p className="tb-membership-muted">New members will appear here.</p>}</Card></div>
    </>}
  </div>;
}

function RequestsPanel({ clubId }: { clubId: string }) {
  const [members, setMembers] = React.useState<Member[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const refresh = React.useCallback(() => { setLoading(true); memberApi.list(clubId, { status: "pending", limit: 100 }).then((result) => { if (result.ok) setMembers(result.data.members); else setError(errorMessage(result.error, "Requests could not be loaded.")); }).finally(() => setLoading(false)); }, [clubId]);
  React.useEffect(() => { refresh(); }, [refresh]);
  async function approve(member: Member) { setBusy(member.membershipId); const result = await memberApi.approve(clubId, member.membershipId); setBusy(null); if (!result.ok) setError(errorMessage(result.error, result.message ?? "The request could not be approved.")); else refresh(); }
  return <div className="tb-membership-panel"><div className="tb-membership-panel__head"><div><h2>Membership requests</h2><p>Approve or decline people asking to join your club. Pending memberships remain restricted until approved.</p></div><Button variant="secondary" onClick={refresh}><RefreshCw size={17} />Refresh</Button></div>{error && <Alert tone="danger" title="Requests unavailable">{error}</Alert>}{loading ? <p className="tb-membership-muted">Loading requests…</p> : members.length === 0 ? <EmptyState title="There are no outstanding membership requests" description="New requests from the registration form will appear here." /> : <div className="tb-membership-request-list">{members.map((member) => <Card key={member.membershipId}><div className="tb-membership-request"><span className="tb-member-avatar">{memberName(member).slice(0, 1).toUpperCase()}</span><div><h3>{memberName(member)}</h3><p>{typeLabel(member.type)} · {member.membershipNumber}</p><small>Requested {new Date(member.createdAt).toLocaleDateString("en-GB", { dateStyle: "medium" })}</small></div><Badge tone="warning">Pending</Badge><Button onClick={() => approve(member)} loading={busy === member.membershipId} disabled={Boolean(busy)}>Approve</Button></div></Card>)}</div>}</div>;
}

function useSettings(clubId: string) {
  const [settings, setSettings] = React.useState<MembershipSettings | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  React.useEffect(() => { membershipApi.settings(clubId).then((result) => { if (result.ok) setSettings(result.data.settings); else setError(errorMessage(result.error, "Membership settings could not be loaded.")); }).finally(() => setLoading(false)); }, [clubId]);
  return { settings, setSettings, loading, error };
}

function FieldsPanel({ clubId }: { clubId: string }) {
  const { settings, setSettings, loading, error } = useSettings(clubId);
  const [saving, setSaving] = React.useState(false);
  const [newLabel, setNewLabel] = React.useState("");
  const [message, setMessage] = React.useState<string | null>(null);
  if (loading) return <div className="tb-membership-panel"><p className="tb-membership-muted">Loading fields…</p></div>;
  if (!settings) return <div className="tb-membership-panel"><Alert tone="danger" title="Fields unavailable">{error ?? "Membership fields could not be loaded."}</Alert></div>;
  const current = settings;
  async function save(fields: MembershipField[]) { setSaving(true); setMessage(null); const result = await membershipApi.saveSettings(clubId, { fields }); setSaving(false); if (result.ok) { setSettings(result.data.settings); setMessage("Fields saved."); } else setMessage(errorMessage(result.error, "Fields could not be saved.")); }
  function addField(e: React.FormEvent) { e.preventDefault(); const label = newLabel.trim(); if (!label) return; const id = `${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Date.now()}`; setNewLabel(""); void save([...current.fields, { id, key: id, label, type: "text", required: false, enabled: true }]); }
  return <div className="tb-membership-panel"><div className="tb-membership-panel__head"><div><h2>Membership fields</h2><p>Choose which information is collected and displayed for members.</p></div><Badge tone="slate">{current.fields.length} fields</Badge></div>{message && <Alert tone="success" title="Fields">{message}</Alert>}<div className="tb-membership-fields">{current.fields.map((field) => <div className="tb-membership-field" key={field.id}><span className="tb-membership-drag">⋮⋮</span><div><strong>{field.label}</strong><small>{field.system ? "Standard field" : "Custom field"} · {field.type}{field.required ? " · Required" : ""}</small></div><label className="tb-switch"><input type="checkbox" checked={field.enabled} disabled={field.system && field.key === "name"} onChange={(e) => void save(current.fields.map((candidate) => candidate.id === field.id ? { ...candidate, enabled: e.target.checked } : candidate))} /><span>{field.enabled ? "Shown" : "Hidden"}</span></label><button type="button" className="tb-membership-icon-button" disabled={field.system} onClick={() => void save(current.fields.filter((candidate) => candidate.id !== field.id))} aria-label={`Remove ${field.label}`}><X size={17} /></button></div>)}</div><form className="tb-membership-inline-form" onSubmit={addField}><TextInput label="Add a custom field" id="membership-new-field" value={newLabel} onChange={(e) => setNewLabel(e.target.value)} placeholder="e.g. Emergency contact" /><Button type="submit" disabled={!newLabel.trim() || saving}><Plus size={17} />Add field</Button></form></div>;
}

function RegistrationPanel({ clubId }: { clubId: string }) {
  const { settings, setSettings, loading, error } = useSettings(clubId);
  const [saving, setSaving] = React.useState(false);
  const [message, setMessage] = React.useState<string | null>(null);
  if (loading) return <div className="tb-membership-panel"><p className="tb-membership-muted">Loading registration form…</p></div>;
  if (!settings) return <div className="tb-membership-panel"><Alert tone="danger" title="Registration form unavailable">{error ?? "Registration settings could not be loaded."}</Alert></div>;
  const current = settings;
  async function save(registration: MembershipSettings["registration"]) { setSaving(true); const result = await membershipApi.saveSettings(clubId, { registration }); setSaving(false); if (result.ok) { setSettings(result.data.settings); setMessage("Registration form saved."); } else setMessage(errorMessage(result.error, "Registration form could not be saved.")); }
  return <div className="tb-membership-panel"><div className="tb-membership-panel__head"><div><h2>Registration form</h2><p>Preview and control the form people use to request membership.</p></div><Badge tone={current.registration.enabled ? "mint" : "slate"}>{current.registration.enabled ? "Published" : "Not accepting"}</Badge></div>{message && <Alert tone="success" title="Registration form">{message}</Alert>}<Card><div className="tb-registration-preview"><div className="tb-registration-preview__head"><div><span className="tb-membership-eyebrow">Club registration</span><h3>Join the club</h3><p>{current.registration.intro}</p></div><CheckCircle2 size={30} aria-hidden="true" /></div><div className="tb-registration-preview__fields">{current.fields.filter((field) => field.enabled).map((field) => <div key={field.id}><span>{field.label}{field.required ? " *" : ""}</span><div /></div>)}</div><Button disabled><UserPlusIcon />Submit application</Button></div></Card><div className="tb-membership-settings-grid"><label className="tb-membership-check"><input type="checkbox" checked={current.registration.enabled} onChange={(e) => void save({ ...current.registration, enabled: e.target.checked })} /> Accept new applications</label><label className="tb-membership-check"><input type="checkbox" checked={current.registration.requireApproval} onChange={(e) => void save({ ...current.registration, requireApproval: e.target.checked })} /> Require club approval</label></div><Textarea label="Introductory copy" id="registration-intro" value={current.registration.intro} onChange={(e) => setSettings({ ...current, registration: { ...current.registration, intro: e.target.value } })} /><div className="tb-membership-form-actions"><Button onClick={() => void save(current.registration)} loading={saving}>Save registration form</Button></div></div>;
}

function UserPlusIcon() { return <Users size={17} aria-hidden="true" />; }

function GroupsPanel({ clubId }: { clubId: string }) {
  const { settings, setSettings, loading, error } = useSettings(clubId);
  const [name, setName] = React.useState("");
  const [message, setMessage] = React.useState<string | null>(null);
  if (loading) return <div className="tb-membership-panel"><p className="tb-membership-muted">Loading groups…</p></div>;
  if (!settings) return <div className="tb-membership-panel"><Alert tone="danger" title="Groups unavailable">{error ?? "Member groups could not be loaded."}</Alert></div>;
  const current = settings;
  async function save(groups: MembershipGroup[]) { const result = await membershipApi.saveSettings(clubId, { groups }); if (result.ok) { setSettings(result.data.settings); setMessage("Groups saved."); } else setMessage(errorMessage(result.error, "Groups could not be saved.")); }
  function add(e: React.FormEvent) { e.preventDefault(); if (!name.trim()) return; void save([...current.groups, { id: `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Date.now()}`, name: name.trim(), description: "", colour: "#5cfcd3" }]); setName(""); }
  return <div className="tb-membership-panel"><div className="tb-membership-panel__head"><div><h2>Member groups</h2><p>Create reusable groups for communications, safeguarding, volunteers, or subscriptions.</p></div><Button onClick={() => document.getElementById("membership-group-name")?.focus()}><Plus size={17} />Add group</Button></div>{message && <Alert tone="success" title="Member groups">{message}</Alert>}<div className="tb-membership-group-grid">{current.groups.map((group) => <Card key={group.id}><div className="tb-membership-group-card"><span className="tb-membership-group-dot" style={{ background: group.colour }} /><div><h3>{group.name}</h3><p>{group.description || "No description yet"}</p></div><button className="tb-membership-icon-button" onClick={() => void save(current.groups.filter((candidate) => candidate.id !== group.id))} aria-label={`Remove ${group.name}`}><X size={17} /></button></div></Card>)}{current.groups.length === 0 && <EmptyState title="No member groups yet" description="Add a group to organise your members beyond teams and roles." />}</div><form className="tb-membership-inline-form" onSubmit={add}><TextInput label="Group name" id="membership-group-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Volunteers" /><Button type="submit" disabled={!name.trim()}><Plus size={17} />Add group</Button></form></div>;
}

function TeamsPanel({ clubId }: { clubId: string }) {
  const [teams, setTeams] = React.useState<TeamSummary[]>([]);
  const [loading, setLoading] = React.useState(true);
  React.useEffect(() => { teamApi.list(clubId).then((result) => { if (result.ok) setTeams(result.data.teams); }).finally(() => setLoading(false)); }, [clubId]);
  return <div className="tb-membership-panel"><div className="tb-membership-panel__head"><div><h2>Membership teams</h2><p>See how club membership connects to squads and team roles.</p></div><Button onClick={() => { window.location.href = "/teams"; }}>Open Teams <ArrowRight size={17} /></Button></div>{loading ? <p className="tb-membership-muted">Loading teams…</p> : teams.length === 0 ? <EmptyState title="No teams yet" description="Create your first team before assigning members to a squad." /> : <div className="tb-membership-team-grid">{teams.map((team) => <a className="tb-membership-team-card" href={`/teams/${team.id}`} key={team.id}><span className="tb-membership-team-card__icon"><Users size={20} /></span><span><strong>{team.name}</strong><small>{team.ageGroup ?? "Club team"}</small></span><span className="tb-membership-team-card__count">{team.playerCount}<small>players</small></span><ArrowRight size={17} /></a>)}</div>}</div>;
}

function ImportPanel({ clubId, onDone }: { clubId: string; onDone: () => void }) {
  const [open, setOpen] = React.useState(false);
  return <div className="tb-membership-panel"><div className="tb-membership-panel__head"><div><h2>Import members</h2><p>Bring your existing membership list into TeamBaze with a CSV upload.</p></div><FileSpreadsheet size={32} aria-hidden="true" /></div><Card><div className="tb-membership-step-list"><div><strong>1</strong><span><b>Prepare your spreadsheet</b><small>Use the template and include an email address for each person.</small></span><a href={`/api/clubs/${clubId}/members/export?format=csv`}>Download current members</a></div><div><strong>2</strong><span><b>Upload the CSV</b><small>Existing accounts are matched by email; new memberships start as pending.</small></span><Button onClick={() => setOpen(true)}>Choose CSV file</Button></div><div><strong>3</strong><span><b>Review the result</b><small>Every row receives a clear created, skipped, or error outcome.</small></span><Badge tone="slate">UTF-8 CSV</Badge></div></div></Card>{open && <ImportMembersDialog clubId={clubId} onClose={() => setOpen(false)} onImported={() => { setOpen(false); onDone(); }} />}</div>;
}

function ExportPanel({ clubId }: { clubId: string }) {
  return <div className="tb-membership-panel"><div className="tb-membership-panel__head"><div><h2>Export members</h2><p>Download the membership database for reporting, backups, or migration.</p></div><Download size={32} aria-hidden="true" /></div><Card><div className="tb-membership-export-card"><div><span className="tb-membership-eyebrow">Full membership database</span><h3>Export all member records</h3><p>The export includes membership number, name, email where permitted, type, status, roles, and dates.</p></div><div className="tb-membership-export-actions"><a className="tb-button tb-button--primary" href={membershipApi.exportUrl(clubId, "csv")}><Download size={17} />Download CSV</a><a className="tb-button tb-button--secondary" href={membershipApi.exportUrl(clubId, "json")}><Download size={17} />Download JSON</a></div></div></Card><Alert tone="warning" title="Handle exports carefully">Membership exports contain personal data. Store them securely and delete temporary copies when they are no longer needed.</Alert></div>;
}

function ConflictsPanel({ clubId }: { clubId: string }) {
  const { members, loading } = useMembershipData(clubId);
  const conflicts = React.useMemo(() => {
    const byEmail = new Map<string, Member[]>();
    const byNumber = new Map<string, Member[]>();
    for (const member of members) {
      if (member.user.email) byEmail.set(member.user.email.toLowerCase(), [...(byEmail.get(member.user.email.toLowerCase()) ?? []), member]);
      if (member.membershipNumber) byNumber.set(member.membershipNumber, [...(byNumber.get(member.membershipNumber) ?? []), member]);
    }
    return [...[...byEmail.values()].filter((group) => group.length > 1).map((group) => ({ label: "Duplicate email address", members: group })), ...[...byNumber.values()].filter((group) => group.length > 1).map((group) => ({ label: "Duplicate membership number", members: group }))];
  }, [members]);
  return <div className="tb-membership-panel"><div className="tb-membership-panel__head"><div><h2>Membership conflicts</h2><p>Check for duplicate records before you send communications or export your database.</p></div><ShieldAlert size={32} aria-hidden="true" /></div>{loading ? <p className="tb-membership-muted">Checking membership records…</p> : conflicts.length === 0 ? <div className="tb-membership-clean"><CheckCircle2 size={42} /><h3>Your membership database is clean</h3><p>No duplicate emails or membership numbers were found.</p></div> : <div className="tb-membership-conflicts">{conflicts.map((conflict, index) => <Card key={`${conflict.label}-${index}`}><div className="tb-membership-conflict"><ShieldAlert size={21} /><div><h3>{conflict.label}</h3>{conflict.members.map((member) => <p key={member.membershipId}>{memberName(member)} · {member.membershipNumber}</p>)}</div><Button variant="secondary">Review in database</Button></div></Card>)}</div>}</div>;
}

export function MembershipWorkspace({ clubId, permissions, initialView = "dashboard" }: { clubId: string; permissions: string[]; initialView?: string }) {
  const [view, setView] = React.useState<MembershipView>(isView(initialView) ? initialView : "dashboard");
  const [reloadToken, setReloadToken] = React.useState(0);
  function navigate(next: MembershipView) {
    setView(next);
    window.history.replaceState(null, "", `/members?view=${next}`);
  }
  return <div className="tb-membership-workspace">
    <div className="tb-page__head"><div><span className="tb-membership-eyebrow">Club operations</span><h1>Membership</h1><p>Manage your member database, requests, registration journey, groups, and data.</p></div><div className="tb-membership-head-actions"><Button variant="secondary" onClick={() => navigate("import")}><FileSpreadsheet size={18} />Import CSV</Button><Button onClick={() => navigate("database")}><Plus size={18} />Add member</Button></div></div>
    <div className="tb-membership-layout"><MemberNav view={view} onChange={navigate} /><main className="tb-membership-main" key={`${view}-${reloadToken}`}>{view === "dashboard" && <DashboardPanel clubId={clubId} onNavigate={navigate} />}{view === "database" && <><MembersWorkspace clubId={clubId} permissions={permissions} /><div className="tb-membership-guardian-wrap"><GuardiansPanel clubId={clubId} permissions={permissions} /></div></>}{view === "requests" && <RequestsPanel clubId={clubId} />}{view === "fields" && <FieldsPanel clubId={clubId} />}{view === "registration" && <RegistrationPanel clubId={clubId} />}{view === "groups" && <GroupsPanel clubId={clubId} />}{view === "teams" && <TeamsPanel clubId={clubId} />}{view === "import" && <ImportPanel clubId={clubId} onDone={() => setReloadToken((value) => value + 1)} />}{view === "export" && <ExportPanel clubId={clubId} />}{view === "conflicts" && <ConflictsPanel clubId={clubId} />}</main></div>
  </div>;
}
