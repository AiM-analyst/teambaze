"use client";

import * as React from "react";
import { CheckCircle2, CircleX, Building2, GraduationCap, Network } from "lucide-react";
import { useRouter } from "next/navigation";
import { Alert, Badge, Button, Card, Select, TextInput, Textarea } from "@teambaze/ui";
import { COUNTRY_OPTIONS, CURRENCY_OPTIONS, TIMEZONE_OPTIONS, citiesForCountry, countryDefaults, dialCodeForCountry, normalisePhoneForCountry, regionsForCountry } from "../../lib/regions";
import { TEAM_CSV_TEMPLATE, parseTeamCsv } from "../../lib/team-import";
import { STAFF_CSV_TEMPLATE, parseStaffCsv } from "../../lib/staff-import";

type Json = Record<string, unknown>;

async function submitJson<T>(url: string, method: string, body: Json): Promise<{ ok: boolean; data?: T; error?: string; details?: Json }> {
 try {
 const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
 const data = await res.json();
 const fieldMessage = Array.isArray(data.fields) ? data.fields.find((field: unknown) => field && typeof field === "object" && "message" in field)?.message : undefined;
 if (!res.ok || data.ok === false) return { ok: false, error: fieldMessage ?? data.message ?? data.error ?? "The request could not be completed.", details: data };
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
 <fieldset className="tb-onb__typegrid" aria-label="Organisation type">
 {[
 { value: "club", title: "Club", icon: Building2, body: "One club with teams, members and fixtures." },
 { value: "academy", title: "Academy", icon: GraduationCap, body: "Age-group pathways with guardians and safeguarding." },
 { value: "franchise", title: "Franchise / Group", icon: Network, body: "A club group with multiple sites." },
 ].map((t) => (
 <label key={t.value} className="tb-type">
 <input type="radio" name="organisationType" value={t.value} checked={value === t.value} onChange={() => setValue(t.value)} />
 <Card className="tb-type__card"><t.icon size={22} aria-hidden="true" /><span className="tb-type__title">{t.title}</span><p>{t.body}</p></Card>
 </label>
 ))}
 </fieldset>
 <Message error={error} success={null} />
 <nav className="tb-onb__stepnav">
 <Button variant="primary" onClick={next} loading={busy}>Continue to club details</Button>
 </nav>
 </Card>
 );
}

export interface ClubDraft {
 name?: string; shortName?: string; description?: string; history?: string;
 contactEmail?: string; contactPhone?: string; address?: string; city?: string; state?: string;
 country?: string; timezone?: string; currency?: string; websiteUrl?: string;
 homeVenueName?: string;
}

function AvailabilityStatus({ field, status }: { field: "Club name" | "Short name"; status: "idle" | "checking" | "available" | "taken" }) {
 if (status === "idle") return null;
 if (status === "checking") return <p className="tb-availability tb-availability--checking" role="status">Checking {field.toLowerCase()} availability…</p>;
 if (status === "taken") return <p className="tb-availability tb-availability--taken" role="alert"><CircleX size={15} aria-hidden="true" /> {field} already exists. Choose another.</p>;
 return <p className="tb-availability tb-availability--available" role="status"><CheckCircle2 size={15} aria-hidden="true" /> {field} is available.</p>;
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
 const [form, setForm] = React.useState({ name: initial.name ?? "", shortName: initial.shortName ?? "", description: initial.description ?? "", history: initial.history ?? "", contactEmail: initial.contactEmail ?? "", contactPhone: initial.contactPhone ?? "", websiteUrl: initial.websiteUrl ?? "", address: initial.address ?? "", city: initial.city ?? "", state: initial.state ?? "", country: initial.country ?? "", timezone: initial.timezone ?? "Europe/London", currency: initial.currency ?? "GBP", homeVenueName: initial.homeVenueName ?? "" });
 const [error, setError] = React.useState<string | null>(null);
 const [busy, setBusy] = React.useState(false);
 const [availability, setAvailability] = React.useState<{ name: "idle" | "checking" | "available" | "taken"; shortName: "idle" | "checking" | "available" | "taken" }>({ name: "idle", shortName: "idle" });
 const initialStates = regionsForCountry(initial.country);
 const initialCities = citiesForCountry(initial.country);
 const [stateMode, setStateMode] = React.useState(initial.state && initialStates.some((item) => item.value === initial.state) ? initial.state : initial.state ? "OTHER" : "");
 const [cityMode, setCityMode] = React.useState(
   initial.city && initialCities.some((city) => city.value === initial.city) ? initial.city : initial.city ? "OTHER" : "",
 );
 const stateOptions = regionsForCountry(form.country);
 const cityOptions = citiesForCountry(form.country);
 const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value });

 // Live duplicate check: debounced 400ms, aborted on every keystroke. The POST
 // handler's 409 remains the source of truth; this only warns early.
 React.useEffect(() => {
 if (existingClubId) { setAvailability({ name: "idle", shortName: "idle" }); return; }
 const name = form.name.trim();
 const shortName = form.shortName.trim();
 if (name.length < 2) { setAvailability({ name: "idle", shortName: "idle" }); return; }
 const controller = new AbortController();
 setAvailability({ name: "checking", shortName: shortName.length >= 2 ? "checking" : "idle" });
 const timer = setTimeout(async () => {
 try {
 const res = await fetch(`/api/onboarding/clubs/check?name=${encodeURIComponent(name)}&shortName=${encodeURIComponent(shortName)}`, { signal: controller.signal });
 const data = await res.json();
 if (!controller.signal.aborted) setAvailability({
   name: data.nameTaken ? "taken" : "available",
   shortName: shortName.length >= 2 ? (data.shortNameTaken ? "taken" : "available") : "idle",
 });
 } catch {
 if (!controller.signal.aborted) setAvailability({ name: "idle", shortName: "idle" });
 }
 }, 400);
 return () => { clearTimeout(timer); controller.abort(); };
 }, [form.name, form.shortName, existingClubId]);
 const nameTaken = availability.name === "taken";
 const shortNameTaken = availability.shortName === "taken";
 const checkingAvailability = availability.name === "checking" || availability.shortName === "checking";
 async function save(e: React.FormEvent) {
 e.preventDefault(); setBusy(true); setError(null);
 const payload = { ...form, contactPhone: normalisePhoneForCountry(form.contactPhone, form.country) };
 if (existingClubId) {
 const profilePayload = {
   name: payload.name,
   description: payload.description,
   contactEmail: payload.contactEmail,
   contactPhone: payload.contactPhone,
   websiteUrl: payload.websiteUrl,
   address: payload.address,
   city: payload.city,
   state: payload.state,
   country: payload.country,
 };
 const profileResult = await submitJson(`/api/clubs/${existingClubId}`, "PATCH", profilePayload);
 if (!profileResult.ok) { setError(profileResult.error ?? null); setBusy(false); return; }
 const settingsResult = await submitJson(`/api/clubs/${existingClubId}/settings`, "PATCH", { timezone: payload.timezone, currency: payload.currency });
 if (!settingsResult.ok) { setError(settingsResult.error ?? null); setBusy(false); return; }
 const brandingResult = await submitJson(`/api/clubs/${existingClubId}/branding`, "PATCH", { shortName: payload.shortName || null });
 if (!brandingResult.ok) { setError(brandingResult.error ?? null); setBusy(false); return; }
 router.push(`/welcome/club/branding?clubId=${existingClubId}`);
 return;
 }
 const result = await submitJson<{ clubId: string }>("/api/onboarding/clubs", "POST", { ...payload, organisationType });
 if (!result.ok) { setError(result.error ?? null); setBusy(false); return; }
 router.push(`/welcome/club/branding?clubId=${result.data?.clubId}`);
 }
 return (
 <form className="tb-club__form" onSubmit={save}>
 <div className="tb-club__grid">
 <div className="tb-field-with-status">
  <TextInput label="Club name" id="club-name" value={form.name} onChange={set("name")} required error={nameTaken ? "That club name already exists." : undefined} />
  <AvailabilityStatus field="Club name" status={availability.name} />
 </div>
 <div className="tb-field-with-status">
  <TextInput label="Short name" id="club-short" value={form.shortName} onChange={set("shortName")} hint="Used in fixtures and member numbers" error={shortNameTaken ? "That short name already exists." : undefined} />
  <AvailabilityStatus field="Short name" status={availability.shortName} />
 </div>
 <TextInput label="Contact email" id="club-email" type="email" value={form.contactEmail} onChange={set("contactEmail")} required />
 <TextInput label="Contact phone" id="club-phone" type="tel" inputMode="tel" autoComplete="tel" value={form.contactPhone} onChange={set("contactPhone")} onBlur={() => setForm((previous) => ({ ...previous, contactPhone: normalisePhoneForCountry(previous.contactPhone, previous.country) }))} required placeholder={dialCodeForCountry(form.country) ? `${dialCodeForCountry(form.country)} 20 0000 0000` : "+ country code and number"} hint={dialCodeForCountry(form.country) ? `Use the ${dialCodeForCountry(form.country)} country code.` : "Choose a country to set the calling code."} />
 <Select label="Country / region" id="club-country" value={form.country} required onChange={(e) => {
   const country = e.target.value;
   const defaults = countryDefaults(country);
   setStateMode("");
   setCityMode("");
   setForm((previous) => ({ ...previous, country, state: "", city: "", contactPhone: normalisePhoneForCountry(previous.contactPhone, country), ...(defaults ?? {}) }));
 }} options={[{ value: "", label: "Choose a country or region" }, ...COUNTRY_OPTIONS.map((country) => ({ ...country }))]} />
 <Select label="State / province / region" id="club-state" value={stateMode} required onChange={(e) => {
   const value = e.target.value;
   setStateMode(value);
   setForm((previous) => ({ ...previous, state: value === "OTHER" ? "" : value }));
 }} options={[{ value: "", label: form.country ? "Choose a state or region" : "Choose a country first" }, ...stateOptions, { value: "OTHER", label: "Other / not listed" }]} />
 {stateMode === "OTHER" && <TextInput label="State / region name" id="club-state-other" value={form.state} onChange={set("state")} placeholder="Enter your state or region" required />}
 <Select label="City" id="club-city" value={cityMode} required onChange={(e) => {
   const value = e.target.value;
   setCityMode(value);
   setForm((previous) => ({ ...previous, city: value === "OTHER" ? "" : value }));
 }} options={[{ value: "", label: form.country ? "Choose a city" : "Choose a country first" }, ...cityOptions, { value: "OTHER", label: "Other / not listed" }]} />
 {cityMode === "OTHER" && <TextInput label="City name" id="club-city-other" value={form.city} onChange={set("city")} placeholder="Enter your city" required />}
 <TextInput label="Street / ground address" id="club-address" value={form.address} onChange={set("address")} placeholder="Street address or ground address" required />
 <TextInput label="Home venue" id="club-venue" value={form.homeVenueName} onChange={set("homeVenueName")} placeholder="e.g. Westland Cricket Ground" required />
 <Select label="Time zone" id="club-tz" value={form.timezone} required onChange={set("timezone")} options={TIMEZONE_OPTIONS.map((timezone) => ({ ...timezone }))} />
 <Select label="Currency" id="club-currency" value={form.currency} required onChange={set("currency")} options={CURRENCY_OPTIONS.map((currency) => ({ ...currency }))} />
 </div>
 <Textarea label="Description" id="club-description" value={form.description} onChange={set("description")} required placeholder="Tell members what your club is about." />
 <Message error={error} success={null} />
 <nav className="tb-onb__stepnav"><Button type="submit" loading={busy} disabled={nameTaken || shortNameTaken || checkingAvailability}>{existingClubId ? "Save identity" : "Create club"}</Button></nav>
 </form>
 );
}

export interface MediaAsset { id: string; objectKey: string; fileName: string; mimeType: string; url?: string }

const BRAND_SWATCHES = [
  "#0F766E", "#14B8A6", "#22C55E", "#84CC16", "#F59E0B", "#EF4444",
  "#EC4899", "#8B5CF6", "#2563EB", "#0F172A", "#475569", "#FFFFFF",
];

function validColour(value: string, fallback: string): string {
 const trimmed = value.trim();
 if (/^#[0-9a-f]{6}$/i.test(trimmed)) return trimmed.toUpperCase();
 if (/^[0-9a-f]{6}$/i.test(trimmed)) return `#${trimmed.toUpperCase()}`;
 if (/^#[0-9a-f]{3}$/i.test(trimmed)) return `#${trimmed.slice(1).split("").map((c) => `${c}${c}`).join("").toUpperCase()}`;
 return fallback;
}

function ColourPicker({ label, value, onChange, fallback }: { label: string; value: string; onChange: (value: string) => void; fallback: string }) {
 const safeValue = validColour(value, fallback);
 const commit = (next: string) => onChange(validColour(next, safeValue));
 return (
  <div className="tb-colour-picker">
   <span className="tb-colour-picker__label">{label}</span>
   <div className="tb-colour-picker__control">
    <input
     className="tb-colour-picker__native"
     type="color"
     value={safeValue}
     aria-label={`${label} colour selector`}
     onChange={(e) => commit(e.target.value)}
    />
    <input
     className="tb-colour-picker__hex"
     value={value}
     aria-label={`${label} HEX value`}
     spellCheck={false}
     onChange={(e) => onChange(e.target.value)}
     onBlur={(e) => commit(e.target.value)}
    />
   </div>
   <div className="tb-colour-picker__swatches" role="group" aria-label={`${label} preset colours`}>
    {BRAND_SWATCHES.map((swatch) => (
     <button
      key={swatch}
      type="button"
      className={`tb-colour-picker__swatch${safeValue === swatch ? " tb-colour-picker__swatch--active" : ""}`}
      style={{ backgroundColor: swatch }}
      aria-label={`Use ${swatch}`}
      aria-pressed={safeValue === swatch}
      onClick={() => onChange(swatch)}
     />
    ))}
   </div>
  </div>
 );
}

export function BrandingForm({ clubId, initialLogo, initialPrimary, initialSecondary, assets, inSettings = false }: { clubId: string; initialLogo?: string | null; initialPrimary?: string | null; initialSecondary?: string | null; assets: MediaAsset[]; inSettings?: boolean }) {
 const router = useRouter();
 const [file, setFile] = React.useState<File | null>(null);
 const [savedLogo, setSavedLogo] = React.useState(initialLogo ?? "");
 const fileInput = React.useRef<HTMLInputElement>(null);
 const [primaryColour, setPrimaryColour] = React.useState(initialPrimary ?? "#0F766E");
 const [secondaryColour, setSecondaryColour] = React.useState(initialSecondary ?? "#1E293B");
 const [error, setError] = React.useState<string | null>(null);
 const [success, setSuccess] = React.useState<string | null>(null);
 const [busy, setBusy] = React.useState(false);
 async function save(e: React.FormEvent) {
 e.preventDefault(); setBusy(true); setError(null); setSuccess(null);
 let logoUrl = savedLogo;
 if (file) {
 try {
 const fd = new FormData(); fd.append("file", file); fd.append("purpose", "logo");
 const res = await fetch(`/api/clubs/${clubId}/media`, { method: "POST", body: fd });
 const data = await res.json();
 if (!res.ok) { setError(data.message ?? "Logo upload failed."); setBusy(false); return; }
 logoUrl = data.asset.url ?? `/api/media/local/${data.asset.objectKey}`;
 } catch {
 setError("The upload could not connect. Please try again.");
 setBusy(false);
 return;
 }
 }
 const nextPrimary = validColour(primaryColour, "#0F766E");
 const nextSecondary = validColour(secondaryColour, "#1E293B");
 const result = await submitJson(`/api/clubs/${clubId}/branding`, "PATCH", { logoUrl, primaryColour: nextPrimary, secondaryColour: nextSecondary });
 if (!result.ok) { setError(result.error ?? null); setBusy(false); return; }
 setSuccess("Club branding saved.");
 setPrimaryColour(nextPrimary);
 setSecondaryColour(nextSecondary);
 setSavedLogo(logoUrl);
 setFile(null);
 if (fileInput.current) fileInput.current.value = "";
 if (inSettings) {
  setBusy(false);
  router.refresh();
 } else {
  router.push(`/welcome/club/rosters?clubId=${clubId}`);
 }
 }
 return (
 <form className="tb-club__form" onSubmit={save}>
 <Card>
 <div className="tb-cardhead"><h2>Club crest / logo</h2><Badge tone="slate">PNG, JPEG or WebP · max 5 MB</Badge></div>
 {savedLogo && <img src={savedLogo} alt="Current club logo" width={96} height={96} />}
 <label className="tb-setup__upload">Choose club crest<input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></label>
 <div className="tb-club__grid">
 <ColourPicker label="Primary colour" value={primaryColour} fallback="#0F766E" onChange={setPrimaryColour} />
 <ColourPicker label="Secondary colour" value={secondaryColour} fallback="#1E293B" onChange={setSecondaryColour} />
 </div>
 <div className="tb-brand-preview" style={{ backgroundColor: validColour(primaryColour, "#0F766E") }}>
  <div><span className="tb-brand-preview__eyebrow">Live brand preview</span><strong style={{ color: validColour(secondaryColour, "#1E293B") }}>Your club workspace</strong></div>
  <button type="button" style={{ backgroundColor: validColour(secondaryColour, "#1E293B"), color: validColour(primaryColour, "#0F766E") }}>Example action</button>
 </div>
 </Card>
 {assets.length > 0 && <Card><div className="tb-cardhead"><h2>Saved media</h2></div><ul>{assets.map((a) => <li key={a.id}>{a.fileName}</li>)}</ul></Card>}
 <Message error={error} success={success} />
 <nav className="tb-onb__stepnav"><Button type="submit" loading={busy}>{inSettings ? "Save club branding" : "Save branding and continue"}</Button></nav>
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
 const [csv, setCsv] = React.useState("");
 const [fileName, setFileName] = React.useState<string | null>(null);
 const [importBusy, setImportBusy] = React.useState(false);
 const [importSummary, setImportSummary] = React.useState<string | null>(null);
 async function add(e: React.FormEvent) {
 e.preventDefault(); setError(null);
 const result = await submitJson<{ team: TeamRecord }>(`/api/clubs/${clubId}/teams`, "POST", { name, ageGroup });
 if (!result.ok) { setError(result.error ?? null); return; }
 setTeams([...teams, result.data!.team]); setName(""); setAgeGroup(""); router.refresh();
 }
 async function onFile(event: React.ChangeEvent<HTMLInputElement>) {
  const file = event.target.files?.[0];
  if (!file) return;
  setFileName(file.name);
  setError(null);
  setImportSummary(null);
  try { setCsv(await file.text()); } catch { setError("That file could not be read. Save it as CSV and try again."); }
 }
 function downloadTemplate() {
  const blob = new Blob([TEAM_CSV_TEMPLATE], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "teambaze-teams-template.csv";
  anchor.click();
  URL.revokeObjectURL(url);
 }
 async function importTeams() {
  setError(null);
  setImportSummary(null);
  const parsed = parseTeamCsv(csv);
  if (parsed.rows.length === 0) {
   setError(parsed.errors[0]?.message ?? "No teams were found in the CSV.");
   return;
  }
  setImportBusy(true);
  const added: TeamRecord[] = [];
  let failed = 0;
  for (const row of parsed.rows) {
   const result = await submitJson<{ team: TeamRecord }>(`/api/clubs/${clubId}/teams`, "POST", { name: row.name, ageGroup: row.ageGroup ?? "" });
   if (result.ok && result.data?.team) added.push(result.data.team);
   else failed += 1;
  }
  setImportBusy(false);
  if (added.length) setTeams((previous) => [...previous, ...added]);
  setImportSummary(`Imported ${added.length} team${added.length === 1 ? "" : "s"}.${failed ? ` ${failed} could not be added because they already exist or were invalid.` : ""}${parsed.errors.length ? ` ${parsed.errors.length} row${parsed.errors.length === 1 ? " was" : "s were"} skipped.` : ""}`);
  setCsv("");
  setFileName(null);
 }
 return (
 <>
 <Card><div className="tb-cardhead"><h2>Cricket teams</h2><Badge tone="mint">{teams.length} saved</Badge></div>
 {teams.length === 0 ? <p>No teams saved yet. Add your first squad below.</p> : <ul className="tb-club__list">{teams.map((t) => <li key={t.id} className="tb-club__row"><strong>{t.name}</strong><small>{t.ageGroup ?? "Senior"}</small><Badge tone="slate">{t.status}</Badge></li>)}</ul>}
 </Card>
 <Card>
  <div className="tb-cardhead"><div><h2>Import teams</h2><p className="tb-dash-caption">Upload a CSV when you already have a team list. You can also add teams one at a time below.</p></div><Badge tone="slate">CSV</Badge></div>
  <div className="tb-import-format"><strong>Required columns</strong><code>name</code><code>ageGroup</code><span>Example format: First XI, Senior</span></div>
  <div className="tb-member-import__row">
   <input type="file" accept=".csv,text/csv" onChange={onFile} aria-label="Choose a team CSV file" />
   <Button type="button" variant="secondary" onClick={downloadTemplate}>Download template</Button>
  </div>
  {fileName && <p className="tb-auth__help">Loaded {fileName}</p>}
  <Textarea label="Or paste team CSV" id="team-import-csv" value={csv} onChange={(event) => { setCsv(event.target.value); setImportSummary(null); }} rows={4} placeholder={TEAM_CSV_TEMPLATE} />
  <Button type="button" variant="secondary" loading={importBusy} disabled={!csv.trim() || importBusy} onClick={() => void importTeams()}>Import teams</Button>
  {importSummary && <Alert tone="success" title="Team import finished">{importSummary}</Alert>}
 </Card>
 <form className="tb-club__form" onSubmit={add}>
 <div className="tb-club__grid"><TextInput label="Team or squad name" id="team-name" value={name} onChange={(e) => setName(e.target.value)} required placeholder="e.g. First XI" /><TextInput label="Age group" id="team-age" value={ageGroup} onChange={(e) => setAgeGroup(e.target.value)} placeholder="e.g. U15" /></div>
 <Message error={error} success={null} />
 <nav className="tb-onb__stepnav"><Button type="submit" variant="secondary">Add team</Button></nav>
 </form>
 <nav className="tb-onb__stepnav"><Button type="button" variant="secondary" onClick={() => router.push(`/welcome/club/staff?clubId=${clubId}`)}>Skip for now</Button><Button type="button" onClick={() => router.push(`/welcome/club/staff?clubId=${clubId}`)}>Continue to staff access</Button></nav>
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
 const [sentTo, setSentTo] = React.useState("");
 const [emailSent, setEmailSent] = React.useState(false);
 const [emailError, setEmailError] = React.useState<string | null>(null);
 const [copied, setCopied] = React.useState(false);
 const [selectedInvitationId, setSelectedInvitationId] = React.useState<string | null>(null);
 const [error, setError] = React.useState<string | null>(null);
 const [staffCsv, setStaffCsv] = React.useState("");
 const [staffFileName, setStaffFileName] = React.useState<string | null>(null);
 const [staffImportBusy, setStaffImportBusy] = React.useState(false);
 const [staffImportSummary, setStaffImportSummary] = React.useState<string | null>(null);
 const [staffImportLinks, setStaffImportLinks] = React.useState<Array<{ email: string; link: string }>>([]);
 async function invite(e: React.FormEvent) {
 e.preventDefault(); setError(null); setCopied(false);
 const result = await submitJson<{ token: string; invitation: InvitationRecord; inviteUrl: string; emailSent: boolean; emailError?: string | null }>(`/api/clubs/${clubId}/invitations`, "POST", { email, intendedRole });
 if (!result.ok) {
  if (result.error === "duplicate_invitation") {
   const existing = result.details?.invitation as { id?: unknown } | undefined;
   if (existing && typeof existing.id === "string") setSelectedInvitationId(existing.id);
   setError("This email already has a pending invitation. Click the existing email above to review it; after the person accepts, use Members → Roles to add more roles.");
  } else if (result.error === "duplicate_membership") {
   setError("This person is already a member. Open Members and use Roles to add or change their roles.");
  } else setError(result.error ?? null);
  return;
 }
 setLink(result.data!.inviteUrl ?? `${window.location.origin}/welcome/join?invite=${result.data!.token}`);
 setEmailSent(Boolean(result.data!.emailSent));
 setEmailError(result.data!.emailError ?? null);
 setSentTo(email);
 setInvitations([{ ...result.data!.invitation, email }, ...invitations]); setEmail("");
 }
 async function copyLink() {
 try { await navigator.clipboard.writeText(link); setCopied(true); } catch { setCopied(false); }
 }
 async function onStaffFile(event: React.ChangeEvent<HTMLInputElement>) {
  const file = event.target.files?.[0];
  if (!file) return;
  setStaffFileName(file.name);
  setError(null);
  setStaffImportSummary(null);
  try { setStaffCsv(await file.text()); } catch { setError("That file could not be read. Save it as CSV and try again."); }
 }
 function downloadStaffTemplate() {
  const blob = new Blob([STAFF_CSV_TEMPLATE], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "teambaze-staff-template.csv";
  anchor.click();
  URL.revokeObjectURL(url);
 }
 async function importStaff() {
  setError(null);
  setStaffImportSummary(null);
  setStaffImportLinks([]);
  const parsed = parseStaffCsv(staffCsv);
  if (parsed.rows.length === 0) {
   setError(parsed.errors[0]?.message ?? "No staff rows were found in the CSV.");
   return;
  }
  setStaffImportBusy(true);
  const added: InvitationRecord[] = [];
  const fallbackLinks: Array<{ email: string; link: string }> = [];
  let sent = 0;
  let deliveryFailed = 0;
  let failed = 0;
  for (const row of parsed.rows) {
   const result = await submitJson<{ invitation: InvitationRecord; inviteUrl: string; emailSent: boolean; emailError?: string | null }>(
    `/api/clubs/${clubId}/invitations`,
    "POST",
    { email: row.email, intendedRole: row.intendedRole },
   );
   if (!result.ok || !result.data?.invitation) {
    failed += 1;
    continue;
   }
   added.push({ ...result.data.invitation, email: row.email });
   if (result.data.emailSent) sent += 1;
   else {
    deliveryFailed += 1;
    fallbackLinks.push({ email: row.email, link: result.data.inviteUrl });
   }
  }
  setStaffImportBusy(false);
  if (added.length) setInvitations((previous) => [...added, ...previous]);
  setStaffImportLinks(fallbackLinks);
  setStaffImportSummary(`Processed ${added.length} invitation${added.length === 1 ? "" : "s"}: ${sent} email${sent === 1 ? "" : "s"} sent.${deliveryFailed ? ` ${deliveryFailed} invitation${deliveryFailed === 1 ? " was" : "s were"} saved but the email provider rejected delivery.` : ""}${failed ? ` ${failed} could not be created.` : ""}${parsed.errors.length ? ` ${parsed.errors.length} row${parsed.errors.length === 1 ? " was" : "s were"} skipped.` : ""}`);
  setStaffCsv("");
  setStaffFileName(null);
 }
 return (
 <>
 <Card><div className="tb-cardhead"><h2>Staff invitations</h2><Badge tone="slate">Pending memberships only</Badge></div>
 {invitations.length === 0 ? <p>No staff invited yet.</p> : <>
  <p className="tb-auth__help">Each email appears once. Click an email to select it; once the person accepts, use Members → Roles to assign several roles to the same person.</p>
  <ul className="tb-club__list">{invitations.map((i) => <li key={i.id} className={`tb-club__row${selectedInvitationId === i.id ? " tb-club__row--selected" : ""}`}>
   <button type="button" className="tb-onb__email-button" onClick={() => { setSelectedInvitationId(i.id); setEmail(i.email); setError(null); }}>{i.email}</button>
   <span className="tb-club__rowmeta"><small>{i.intendedRole}</small><Badge tone="slate">{i.status}</Badge></span>
  </li>)}</ul>
 </>}
 {link && (
 <Alert tone={emailSent ? "success" : "warning"} title={emailSent ? "Invitation emailed" : "Invitation created — email not sent"}>
 <p>{emailSent ? `We emailed ${sentTo}. You can also share this link directly:` : emailError === "email_not_configured" ? "The invitation was saved, but no email provider is configured in the Worker. Share this link now, then configure a verified Resend sender domain." : "The invitation was saved, but the email provider rejected the message. Check that RESEND_FROM_EMAIL uses a verified Resend domain."}</p>
 <p className="tb-onb__invite-sub" style={{ wordBreak: "break-all" }}>{link}</p>
 <Button type="button" variant="secondary" onClick={copyLink}>{copied ? "Copied" : "Copy link"}</Button>
 </Alert>
 )}
 </Card>
 <Card>
  <div className="tb-cardhead"><div><h2>Import staff from CSV</h2><p className="tb-dash-caption">Invite coaches, managers or administrators in one upload. Use one row per person; each email is checked independently.</p></div><Badge tone="slate">CSV</Badge></div>
  <div className="tb-import-format"><strong>Required columns</strong><code>firstName</code><code>lastName</code><code>email</code><code>intendedRole</code><span>Roles: coach, team_manager, club_admin, finance_officer or webmaster</span></div>
  <div className="tb-member-import__row">
   <input type="file" accept=".csv,text/csv" onChange={onStaffFile} aria-label="Choose a staff CSV file" />
   <Button type="button" variant="secondary" onClick={downloadStaffTemplate}>Download template</Button>
  </div>
  {staffFileName && <p className="tb-auth__help">Loaded {staffFileName}</p>}
  <Textarea label="Or paste staff CSV" id="staff-import-csv" hint="Paste your own rows here. The grey example is only a format guide." value={staffCsv} onChange={(event) => { setStaffCsv(event.target.value); setStaffImportSummary(null); }} rows={5} placeholder={STAFF_CSV_TEMPLATE} />
  <Button type="button" variant="secondary" loading={staffImportBusy} disabled={!staffCsv.trim() || staffImportBusy} onClick={() => void importStaff()}>Import staff</Button>
  {staffImportSummary && <Alert tone={staffImportLinks.length ? "warning" : "success"} title="Staff import finished">
   <p>{staffImportSummary}</p>
   {staffImportLinks.length > 0 && <><p>Email delivery was not accepted for these rows. Copy and share their links:</p><ul>{staffImportLinks.map((item) => <li key={item.email}><strong>{item.email}</strong>: <span style={{ wordBreak: "break-all" }}>{item.link}</span></li>)}</ul></>}
  </Alert>}
 </Card>
 <form className="tb-club__form" onSubmit={invite}>
 {selectedInvitationId && <Alert tone="info" title="Existing person selected">This email is already on the invitation list. Additional roles are managed from Members after they accept the invitation.</Alert>}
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
 <Card><div className="tb-cardhead"><h2>Club details</h2></div>
 <p>{String((review.club as Json)?.name ?? "")}</p><p>{String((review.club as Json)?.contactEmail ?? "")}</p></Card>
 <Card><div className="tb-cardhead"><h2>Teams and staff</h2></div><p>{Array.isArray(review.teams) ? review.teams.length : 0} cricket teams · {Array.isArray(review.invitations) ? review.invitations.length : 0} invitations</p></Card>
 <Message error={error} success={null} />
 <nav className="tb-onb__stepnav"><Button onClick={launch} loading={busy}>Open club workspace</Button></nav>
 </>
 );
}

export function JoinClubForm({ inviteToken }: { inviteToken?: string }) {
 const [code, setCode] = React.useState("");
 const [busy, setBusy] = React.useState(false);
 const [submitted, setSubmitted] = React.useState(false);
 const [error, setError] = React.useState<string | null>(null);

 async function join(e: React.FormEvent) {
  e.preventDefault();
  setBusy(true);
  setError(null);
  const result = inviteToken
    ? await submitJson(`/api/invitations/${encodeURIComponent(inviteToken)}/accept`, "POST", {})
    : await submitJson("/api/clubs/join", "POST", { code: code.trim() });
  if (result.ok) setSubmitted(true);
  else if (result.error === "invalid_invitation") setError("This invitation may have expired or been sent to a different email address. Ask your club for a new link.");
  else if (result.error === "invalid_code") setError("That registration code is invalid or expired. Check the code with your club.");
  else setError(result.error ?? "We could not submit your request. Please try again.");
  setBusy(false);
 }

 if (submitted) return (
  <Alert tone="success" title={inviteToken ? "Invitation accepted" : "Request submitted"}>
   Your club administrator can review your membership. If you already have access, you can <a href="/overview">open your workspace</a>.
  </Alert>
 );

 return (
  <form className="tb-club__form" onSubmit={join}>
   {inviteToken ? <p>This invitation is linked to the email address your club invited.</p> : (
    <TextInput label="Club registration code" id="join-code" value={code} onChange={(e) => setCode(e.target.value)} required />
   )}
   <Message error={error} success={null} />
   <nav className="tb-onb__stepnav">
    <Button type="submit" loading={busy}>{inviteToken ? "Accept invitation" : "Request to join"}</Button>
   </nav>
  </form>
 );
}
