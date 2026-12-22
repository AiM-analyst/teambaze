"use client";

import * as React from "react";
import { Alert, Button, Card, TextInput } from "@teambaze/ui";

export function UserProfileEditor({ initial }: { initial: { firstName: string; lastName: string; displayName: string; profileImageUrl: string; email: string } }) {
  const [values, setValues] = React.useState(initial);
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [file, setFile] = React.useState<File | null>(null);
  const initials = values.displayName.trim().split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase() || "TB";
  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true); setError(null); setMessage(null);
    let profileImageUrl = values.profileImageUrl;
    if (file) {
      const form = new FormData(); form.append("file", file);
      const upload = await fetch("/api/profile/photo", { method: "POST", body: form });
      const uploadData = await upload.json().catch(() => ({}));
      if (!upload.ok) { setBusy(false); setError(uploadData.message ?? "Your profile photo could not be uploaded."); return; }
      profileImageUrl = uploadData.profileImageUrl ?? profileImageUrl;
      setValues((current) => ({ ...current, profileImageUrl }));
      setFile(null);
    }
    const response = await fetch("/api/profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...values, profileImageUrl }) });
    const data = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) { setError(data.message ?? "Your profile could not be saved."); return; }
    setValues((current) => ({ ...current, ...data.profile }));
    setMessage("Profile saved. Refresh the page to see your updated avatar everywhere.");
  }
  return <Card>
    <div className="tb-cardhead"><div><h2>My profile</h2><p className="tb-dash-caption">Your name and photo shown to club members.</p></div><span className="tb-member-avatar" aria-hidden="true">{values.profileImageUrl ? <img src={values.profileImageUrl} alt="" /> : initials}</span></div>
    <form className="tb-club__form" onSubmit={save}>
      <div className="tb-club__grid">
        <TextInput label="First name" id="profile-first-name" value={values.firstName} onChange={(event) => setValues({ ...values, firstName: event.target.value })} />
        <TextInput label="Last name" id="profile-last-name" value={values.lastName} onChange={(event) => setValues({ ...values, lastName: event.target.value })} />
        <TextInput label="Display name" id="profile-display-name" value={values.displayName} onChange={(event) => setValues({ ...values, displayName: event.target.value })} required />
        <TextInput label="Email" id="profile-email" value={values.email} disabled hint="Email changes require verification and are handled from account security." />
      </div>
      <TextInput label="Profile picture URL" id="profile-image-url" type="url" value={values.profileImageUrl} onChange={(event) => setValues({ ...values, profileImageUrl: event.target.value })} placeholder="https://… or /api/media/…" hint="Use a public image URL or a saved club media URL." />
      <label className="tb-field"><span className="tb-field__label">Upload profile picture</span><input id="profile-image-file" type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => setFile(event.target.files?.[0] ?? null)} /><small>PNG, JPEG or WebP · max 5 MB</small></label>
      {error && <Alert tone="danger" title="Could not save profile">{error}</Alert>}
      {message && <Alert tone="success" title="Saved">{message}</Alert>}
      <Button type="submit" loading={busy}>Save my profile</Button>
    </form>
  </Card>;
}
