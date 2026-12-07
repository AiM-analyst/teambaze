"use client";

/* Real onboarding forms. Visual styling reuses the existing Figma-aligned
 * onboarding classes; unlike DemoForm these submit to real APIs. */
import * as React from "react";
import { useRouter } from "next/navigation";
import { Alert, Badge, Button, Card, Select, TextInput, Textarea } from "@teambaze/ui";

type Json = Record<string, unknown>;

async function submitJson<T>(url: string, method: string, body: Json): Promise<{ ok: boolean; data?: T; error?: string }> {
 try {
 const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
 const data = await res.json();
 if (!res.ok || data.ok === false) return { ok: false, error: data.message ?? data.error ?? "The request could not be completed." };
 return { ok: true, data };
 } catch {
 return { ok: false, error: "Network error. Check your connection and try again." };
 }
}

function Message({ error, success }: { error: string | null; success: string | null }) {
 return (
 <>
 {error && <Alert tone="danger" title="Could not save">{error}</Alert>}
 {success && <Alert tone="success" title="Saved">{success}</Alert>}
 </>
 );
}

export function OrgTypeForm({ initial }: { initial?: string | null }) {
 const router = useRouter();
 const [value, setValue] = React.useState(initial ?? "club");
 const [error, setError] = React.useState<string | null>(null);
 const [busy, setBusy] = React.useState(false);
 async function next() {
 setBusy(true); setError(null);
 const result = await submitJson("/api/onboarding/draft", "PATCH", { organisationType: value });
 if (!result.ok) { setError(result.error ?? "Could not save your choice."); setBusy(false); return; }
 router.push("/welcome/club");
 }
 return (
 <Card>
 <div className="tb-cardhead"><h2>Organisation type</h2><Badge tone="mint">Saved to your account</Badge></div>
 <div className="tb-onb__typegrid">
 {[
 { value: "club", title: "Club", body: "One club with teams, members and fixtures." },
 { value: "academy", title: "Academy", body: "Age-group pathways with guardians and safeguarding." },
 { value: "franchise", title: "Franchise / Group", body: "A club group with multiple sites." },
 ].map((t) => (
 <label key={t.value} className="tb-type">
 <input type="radio" name="organisationType" value={t.value} checked={value === t.value} onChange={() => setValue(t.value)} />
 <Card className="tb-type__card"><span className="tb-type__title">{t.title}</span><p>{t.body}</p></Card>
 </label>
 ))}
 </div>
 <Message error={error} success={null} />
 <nav className="tb-onb__stepnav">
 <Button variant="primary" onClick={next} loading={busy}>Continue to club identity</Button>
 </nav>
 </Card>
 );
}

export interface ClubDraft {
 name?: string; shortName?: string; description?: string; history?: string;
 contactEmail?: string; contactPhone?: string; address?: string; city?: string; state?: string;
 country?: string; timezone?: string; currency?: string; websiteUrl?: string;
}

export function ClubIdentityForm({
  initial,
  existingClubId,
  organisationType = "club",
}: {
  initial: ClubDraft;
  existingClubId?: string;
  organisationType?: string;
}) {
 const router = useRouter();
 const [form, setForm] = React.useState({ name: initial.name ?? "", shortName: initial.shortName ?? "", description: initial.description ?? "", history: initial.history ?? "", contactEmail: initial.contactEmail ?? "", contactPhone: initial.contactPhone ?? "", websiteUrl: initial.websiteUrl ?? "", address: initial.address ?? "", city: initial.city ?? "", state: initial.state ?? "", country: initial.country ?? "", timezone: initial.timezone ?? "Europe/London", currency: initial.currency ?? "GBP" });
 const [error, setError] = React.useState<string | null>(null);
 const [busy, setBusy] = React.useState(false);
 const [nameTaken, setNameTaken] = React.useState(false);
 const [checkingName, setCheckingName] = React.useState(false);
 const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value });

 // Live duplicate check: debounced 400ms, aborted on every keystroke. The POST
 // handler's 409 remains the source of truth; this only warns early.
 React.useEffect(() => {
 if (existingClubId) return;
 const name = form.name.trim();
 const shortName = form.shortName.trim();
 if (name.length < 2) { setNameTaken(false); setCheckingName(false); return; }
 const controller = new AbortController();
 setCheckingName(true);
 const timer = setTimeout(async () => {
 try {
 const res = await fetch(`/api/onboarding/clubs/check?name=${encodeURIComponent(name)}&shortName=${encodeURIComponent(shortName)}`, { signal: controller.signal });
 const data = await res.json();
 if (!controller.signal.aborted) setNameTaken(Boolean(data.taken));
 } catch {
 if (!controller.signal.aborted) setNameTaken(false);
 } finally {
 if (!controller.signal.aborted) setCheckingName(false);
 }
 }, 400);
 return () => { clearTimeout(timer); controller.abort(); };
 }, [form.name, form.shortName, existingClubId]);
 async function save(e: React.FormEvent) {
 e.preventDefault(); setBusy(true); setError(null);
 if (existingClubId) {
 const res = await submitJson(`/api/clubs/${existingClubId}`, "PATCH", form);
 if (!res.ok) { setError(res.error ?? null); setBusy(false); return; }
 router.push(`/welcome/club/branding?clubId=${existingClubId}`);
 return;
 }
 const result = await submitJson<{ clubId: string }>("/api/onboarding/clubs", "POST", { ...form, organisationType });
 if (!result.ok) { setError(result.error ?? null); setBusy(false); return; }
 router.push(`/welcome/club/branding?clubId=${result.data?.clubId}`);
 }
 return (
 <form className="tb-club__form" onSubmit={save}>
 <div className="tb-club__grid">
 <TextInput label="Club name" id="club-name" value={form.name} onChange={set("name")} required error={nameTaken ? "That club name is already taken. Try a different one." : undefined} hint={checkingName ? "Checking availability…" : undefined} />
 <TextInput label="Short name" id="club-short" value={form.shortName} onChange={set("shortName")} hint="Used in fixtures and member numbers" />
 <TextInput label="Contact email" id="club-email" type="email" value={form.contactEmail} onChange={set("contactEmail")} required />
 <TextInput label="Contact phone" id="club-phone" value={form.contactPhone} onChange={set("contactPhone")} />
 <TextInput label="City" id="club-city" value={form.city} onChange={set("city")} />
 <TextInput label="Country" id="club-country" value={form.country} onChange={set("country")} hint="Two-letter code, e.g. GB" />
 <TextInput label="Time zone" id="club-tz" value={form.timezone} onChange={set("timezone")} />
 <TextInput label="Currency" id="club-currency" value={form.currency} onChange={set("currency")} />
 </div>
 <Textarea label="Description" id="club-description" value={form.description} onChange={set("description")} />
 <Textarea label="Club history" id="club-history" value={form.history} onChange={set("history")} />
 <Message error={error} success={null} />
 <nav className="tb-onb__stepnav"><Button type="submit" loading={busy} disabled={nameTaken || checkingName}>{existingClubId ? "Save identity" : "Create club"}</Button></nav>
 </form>
 );
}

export interface MediaAsset { id: string; objectKey: string; fileName: string; mimeType: string; url?: string }

export function BrandingForm({ clubId, initialLogo, assets }: { clubId: string; initialLogo?: string | null; assets: MediaAsset[] }) {
 const router = useRouter();
 const [file, setFile] = React.useState<File | null>(null);
 const [primaryColour, setPrimaryColour] = React.useState("#0F766E");
 const [secondaryColour, setSecondaryColour] = React.useState("#1E293B");
 const [error, setError] = React.useState<string | null>(null);
 const [success, setSuccess] = React.useState<string | null>(null);
 const [busy, setBusy] = React.useState(false);
 async function save(e: React.FormEvent) {
 e.preventDefault(); setBusy(true); setError(null); setSuccess(null);
 let logoUrl = initialLogo ?? "";
 if (file) {
 const fd = new FormData(); fd.append("file", file); fd.append("purpose", "logo");
 const res = await fetch(`/api/clubs/${clubId}/media`, { method: "POST", body: fd });
 const data = await res.json();
 if (!res.ok) { setError(data.message ?? "Logo upload failed."); setBusy(false); return; }
 logoUrl = data.asset.url ?? `/api/media/local/${data.asset.objectKey}`;
 }
 const result = await submitJson(`/api/clubs/${clubId}/branding`, "PATCH", { logoUrl, primaryColour, secondaryColour });
 if (!result.ok) { setError(result.error ?? null); setBusy(false); return; }
 setSuccess("Club branding saved.");
 router.push(`/welcome/club/rosters?clubId=${clubId}`);
 }
 return (
 <form className="tb-club__form" onSubmit={save}>
 <Card>
 <div className="tb-cardhead"><h2>Club crest / logo</h2><Badge tone="slate">PNG, JPEG or WebP · max 5 MB</Badge></div>
 {initialLogo && <img src={initialLogo} alt="Current club logo" width={96} height={96} />}
 <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
 <div className="tb-club__grid">
 <TextInput label="Primary colour" id="brand-primary" value={primaryColour} onChange={(e) => setPrimaryColour(e.target.value)} />
 <TextInput label="Secondary colour" id="brand-secondary" value={secondaryColour} onChange={(e) => setSecondaryColour(e.target.value)} />
 </div>
 </Card>
 {assets.length > 0 && <Card><div className="tb-cardhead"><h2>Saved media</h2></div><ul>{assets.map((a) => <li key={a.id}>{a.fileName}</li>)}</ul></Card>}
 <Message error={error} success={success} />
 <nav className="tb-onb__stepnav"><Button type="submit" loading={busy}>Save branding and continue</Button></nav>
 </form>
 );
}

export interface TeamRecord { id: string; name: string; slug: string; ageGroup: string | null; status: string }

export function TeamForm({ clubId, initialTeams }: { clubId: string; initialTeams: TeamRecord[] }) {
 const router = useRouter();
 const [teams, setTeams] = React.useState(initialTeams);
 const [name, setName] = React.useState("");
 const [ageGroup, setAgeGroup] = React.useState("");
 const [error, setError] = React.useState<string | null>(null);
 async function add(e: React.FormEvent) {
 e.preventDefault(); setError(null);
 const result = await submitJson<{ team: TeamRecord }>(`/api/clubs/${clubId}/teams`, "POST", { name, ageGroup });
 if (!result.ok) { setError(result.error ?? null); return; }
 setTeams([...teams, result.data!.team]); setName(""); setAgeGroup(""); router.refresh();
 }
 return (
 <>
 <Card><div className="tb-cardhead"><h2>Cricket teams</h2><Badge tone="mint">{teams.length} saved</Badge></div>
 {teams.length === 0 ? <p>No teams saved yet. Add your first squad below.</p> : <ul className="tb-club__list">{teams.map((t) => <li key={t.id} className="tb-club__row"><strong>{t.name}</strong><small>{t.ageGroup ?? "Senior"}</small><Badge tone="slate">{t.status}</Badge></li>)}</ul>}
 </Card>
 <form className="tb-club__form" onSubmit={add}>
 <div className="tb-club__grid"><TextInput label="Team or squad name" id="team-name" value={name} onChange={(e) => setName(e.target.value)} required placeholder="e.g. First XI" /><TextInput label="Age group" id="team-age" value={ageGroup} onChange={(e) => setAgeGroup(e.target.value)} placeholder="e.g. U15" /></div>
 <Message error={error} success={null} />
 <nav className="tb-onb__stepnav"><Button type="submit" variant="secondary">Add team</Button></nav>
 </form>
 <nav className="tb-onb__stepnav"><Button onClick={() => router.push(`/welcome/club/staff?clubId=${clubId}`)}>Continue to staff access</Button></nav>
 </>
 );
}

export interface InvitationRecord { id: string; email: string; intendedRole: string; status: string }

export function StaffForm({ clubId, initialInvitations }: { clubId: string; initialInvitations: InvitationRecord[] }) {
 const router = useRouter();
 const [invitations, setInvitations] = React.useState(initialInvitations);
 const [email, setEmail] = React.useState("");
 const [intendedRole, setIntendedRole] = React.useState("coach");
 const [link, setLink] = React.useState("");
 const [emailSent, setEmailSent] = React.useState(false);
 const [copied, setCopied] = React.useState(false);
 const [error, setError] = React.useState<string | null>(null);
 async function invite(e: React.FormEvent) {
 e.preventDefault(); setError(null); setCopied(false);
 const result = await submitJson<{ token: string; invitation: InvitationRecord; inviteUrl: string; emailSent: boolean }>(`/api/clubs/${clubId}/invitations`, "POST", { email, intendedRole });
 if (!result.ok) { setError(result.error ?? null); return; }
 setLink(result.data!.inviteUrl ?? `${window.location.origin}/welcome/join?invite=${result.data!.token}`);
 setEmailSent(Boolean(result.data!.emailSent));
 setInvitations([{ ...result.data!.invitation, email }, ...invitations]); setEmail("");
 }
 async function copyLink() {
 try { await navigator.clipboard.writeText(link); setCopied(true); } catch { setCopied(false); }
 }
 return (
 <>
 <Card><div className="tb-cardhead"><h2>Staff invitations</h2><Badge tone="slate">Pending memberships only</Badge></div>
 {invitations.length === 0 ? <p>No staff invited yet.</p> : <ul className="tb-club__list">{invitations.map((i) => <li key={i.id} className="tb-club__row"><strong>{i.email}</strong><small>{i.intendedRole}</small><Badge tone="slate">{i.status}</Badge></li>)}</ul>}
 {link && (
 <Alert tone={emailSent ? "success" : "warning"} title={emailSent ? "Invitation emailed" : "Invitation created — email not sent"}>
 <p>{emailSent ? `We emailed ${email}. You can also share this link directly:` : "Email delivery is not configured on this deployment, so nothing was sent. Copy this link and send it to the person yourself:"}</p>
 <p className="tb-onb__invite-sub" style={{ wordBreak: "break-all" }}>{link}</p>
 <Button type="button" variant="secondary" onClick={copyLink}>{copied ? "Copied" : "Copy link"}</Button>
 </Alert>
 )}
 </Card>
 <form className="tb-club__form" onSubmit={invite}>
 <div className="tb-club__grid">
 <TextInput label="Staff email" id="staff-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
 <Select label="Intended role" id="staff-role" value={intendedRole} onChange={(e) => setIntendedRole(e.target.value)} options={[ { value: "coach", label: "Coach" }, { value: "club_admin", label: "Club administrator" }, { value: "team_manager", label: "Team manager" }, { value: "finance_officer", label: "Finance officer" }, { value: "webmaster", label: "Webmaster" } ]} />
 </div>
 <p className="tb-onb__invite-sub">Invites do not grant permissions. Membership stays pending until approved.</p>
 <Message error={error} success={null} />
 <nav className="tb-onb__stepnav"><Button type="submit" variant="secondary">Create invitation</Button></nav>
 </form>
 <nav className="tb-onb__stepnav"><Button onClick={() => router.push(`/welcome/club/review?clubId=${clubId}`)}>Review saved setup</Button></nav>
 </>
 );
}

export function ReviewLaunch({ clubId, review }: { clubId: string; review: Json }) {
 const router = useRouter();
 const [error, setError] = React.useState<string | null>(null);
 const [busy, setBusy] = React.useState(false);
 async function launch() {
 setBusy(true); setError(null);
 const result = await submitJson<{ next: string }>("/api/onboarding/launch", "POST", { clubId });
 if (!result.ok) { setError(result.error ?? null); setBusy(false); return; }
 router.push(result.data?.next ?? "/overview"); router.refresh();
 }
 return (
 <>
 <Card><div className="tb-cardhead"><h2>Saved club identity</h2><Badge tone="mint">From PostgreSQL</Badge></div>
 <p>{String((review.club as Json)?.name ?? "")}</p><p>{String((review.club as Json)?.contactEmail ?? "")}</p></Card>
 <Card><div className="tb-cardhead"><h2>Teams and staff</h2></div><p>{Array.isArray(review.teams) ? review.teams.length : 0} cricket teams · {Array.isArray(review.invitations) ? review.invitations.length : 0} invitations</p></Card>
 <Message error={error} success={null} />
 <nav className="tb-onb__stepnav"><Button onClick={launch} loading={busy}>Launch Club Admin workspace</Button></nav>
 </>
 );
}

export function JoinClubForm({ inviteToken }: { inviteToken?: string }) {
 const router = useRouter();
 const [invite, setInvite] = React.useState(inviteToken ?? "");
 const [code, setCode] = React.useState("");
 const [error, setError] = React.useState<string | null>(null);
 async function acceptInvite(e: React.FormEvent) { e.preventDefault(); setError(null);
 const result = await submitJson(`/api/invitations/${encodeURIComponent(invite)}/accept`, "POST", {});
 if (!result.ok) { setError(result.error ?? null); return; } router.push("/overview"); }
 async function joinCode(e: React.FormEvent) { e.preventDefault(); setError(null);
 const result = await submitJson("/api/clubs/join", "POST", { code });
 if (!result.ok) { setError(result.error ?? null); return; } router.push("/overview"); }
 return (<><form className="tb-club__form" onSubmit={acceptInvite}><TextInput label="Invitation token" id="invite-token" value={invite} onChange={(e) => setInvite(e.target.value)} required /><Button type="submit">Accept invitation</Button></form>
 <form className="tb-club__form" onSubmit={joinCode}><TextInput label="Club registration code" id="join-code" value={code} onChange={(e) => setCode(e.target.value)} required /><Button type="submit" variant="secondary">Join with code</Button></form>
 <Message error={error} success={null} /></>);
}
