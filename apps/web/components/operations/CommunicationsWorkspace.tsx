"use client";

import * as React from "react";
import { Alert, Button, Card, EmptyState, Textarea, TextInput } from "@teambaze/ui";

type Notice = { id: string; subject: string | null; body: string | null; createdAt: string };
export function CommunicationsWorkspace({ clubId, canSend }: { clubId: string; canSend: boolean }) {
  const [notices, setNotices] = React.useState<Notice[]>([]);
  const [subject, setSubject] = React.useState("");
  const [body, setBody] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);
  React.useEffect(() => { fetch(`/api/clubs/${clubId}/communications`).then((response) => response.json()).then((data) => setNotices(Array.isArray(data.notices) ? data.notices : [])).catch(() => setError("Communications could not be loaded.")); }, [clubId]);
  async function send(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError(null); setSuccess(null);
    const response = await fetch(`/api/clubs/${clubId}/communications`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ subject, body }) });
    const data = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) { setError(data.message ?? "The communication could not be sent."); return; }
    setSuccess(`Notice sent to ${data.recipients} active member${data.recipients === 1 ? "" : "s"}. ${data.failed ? `${data.failed} email${data.failed === 1 ? "" : "s"} need attention.` : "Email delivery was queued."}`);
    setSubject(""); setBody("");
    const latest = await fetch(`/api/clubs/${clubId}/communications`).then((res) => res.json()).catch(() => null);
    if (latest?.notices) setNotices(latest.notices);
  }
  return <div className="tb-page">
    <div className="tb-page__head"><div><h1>Communications</h1><p>Send one club update to the in-app feed and member email addresses.</p></div></div>
    {error && <Alert tone="danger" title="Communications unavailable">{error}</Alert>}
    {success && <Alert tone="success" title="Communication sent">{success}</Alert>}
    {canSend ? <Card><div className="tb-cardhead"><div><h2>New club announcement</h2><p className="tb-dash-caption">Every active member receives the notice in TeamBaze and by email.</p></div></div><form className="tb-club__form" onSubmit={send}><TextInput label="Subject" id="communication-subject" value={subject} onChange={(event) => setSubject(event.target.value)} placeholder="e.g. Saturday match moved" required /><Textarea label="Message" id="communication-body" value={body} onChange={(event) => setBody(event.target.value)} placeholder="Write the update for players, parents and staff…" required /><Button type="submit" loading={busy} disabled={!subject.trim() || !body.trim()}>Send club update</Button></form></Card> : <Card><div className="tb-cardhead"><div><h2>Club updates</h2><p className="tb-dash-caption">You can read every club announcement here. Club administrators send updates to all active members by email and in TeamBaze.</p></div></div></Card>}
    <Card><div className="tb-cardhead"><div><h2>Communication feed</h2><p className="tb-dash-caption">Scrollable history of club-wide announcements.</p></div></div><div style={{ maxHeight: 420, overflowY: "auto" }}>{notices.length ? notices.map((notice) => <article key={notice.id} style={{ padding: "var(--d-space-sm) 0", borderBottom: "1px solid var(--tb-border-default)" }}><div className="tb-row" style={{ justifyContent: "space-between" }}><strong>{notice.subject ?? "Club announcement"}</strong><small>{new Date(notice.createdAt).toLocaleString("en-GB")}</small></div><p>{notice.body}</p></article>) : <EmptyState title="No announcements yet" description="Your sent club updates will appear here." />}</div></Card>
  </div>;
}
