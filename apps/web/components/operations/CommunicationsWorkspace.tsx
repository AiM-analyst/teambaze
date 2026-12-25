"use client";

import * as React from "react";
import { Alert, Badge, Button, Card, EmptyState, Select, Textarea, TextInput } from "@teambaze/ui";

type Notice = { id: string; subject: string | null; body: string | null; createdAt: string };
type Delivery = { id: string; subject: string | null; recipientEmail: string; status: string; lastError: string | null; createdAt: string };
type Preview = { count: number; sample: string[] };
type Audience = "all" | "players" | "parents" | "coaches" | "general";
type CommunicationView = "conversations" | "sent" | "compose";

const AUDIENCE_OPTIONS = [
  { value: "all", label: "Everyone (all active members)" },
  { value: "players", label: "Players" },
  { value: "parents", label: "Parents / guardians" },
  { value: "coaches", label: "Coaches & staff" },
  { value: "general", label: "General members & supporters" },
];

export function CommunicationsWorkspace({ clubId, canSend, view = "conversations" }: { clubId: string; canSend: boolean; view?: CommunicationView }) {
  const [notices, setNotices] = React.useState<Notice[]>([]);
  const [subject, setSubject] = React.useState("");
  const [body, setBody] = React.useState("");
  const [audience, setAudience] = React.useState<Audience>("all");
  const [preview, setPreview] = React.useState<Preview>({ count: 0, sample: [] });
  const [history, setHistory] = React.useState<Delivery[]>([]);
  const [busy, setBusy] = React.useState(false);
  const [drafting, setDrafting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);
  const refresh = React.useCallback(async () => {
    try {
      const feedResponse = await fetch(`/api/clubs/${clubId}/communications`);
      const feed = await feedResponse.json();
      if (!feedResponse.ok) throw new Error(feed.message ?? "Communications could not be loaded.");
      setNotices(Array.isArray(feed.notices) ? feed.notices : []);
      if (canSend) {
        const historyResponse = await fetch(`/api/clubs/${clubId}/communications?view=history`);
        const historyData = await historyResponse.json();
        if (historyResponse.ok) setHistory(Array.isArray(historyData.history) ? historyData.history : []);
      }
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Communications could not be loaded.");
    }
  }, [clubId, canSend]);
  React.useEffect(() => { void refresh(); }, [refresh]);
  React.useEffect(() => {
    if (!canSend) return;
    let active = true;
    fetch(`/api/clubs/${clubId}/communications?view=preview&audience=${audience}`)
      .then(async (response) => ({ ok: response.ok, data: await response.json() }))
      .then(({ ok, data }) => {
        if (active && ok) setPreview({ count: Number(data.count) || 0, sample: Array.isArray(data.sample) ? data.sample : [] });
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, [clubId, audience, canSend]);
  async function send(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError(null); setSuccess(null);
    const response = await fetch(`/api/clubs/${clubId}/communications`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ subject, body, audience }) });
    const data = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) { setError(data.message ?? "The communication could not be sent."); return; }
    const audienceLabel = AUDIENCE_OPTIONS.find((option) => option.value === audience)?.label ?? "selected members";
    setSuccess(`Notice sent to ${data.recipients} ${audienceLabel.toLowerCase()}. ${data.failed ? `${data.failed} email${data.failed === 1 ? "" : "s"} need attention.` : "Email delivery was queued."}`);
    setSubject(""); setBody(""); setAudience("all");
    await refresh();
  }
  async function draftWithAi() {
    if (!subject.trim()) {
      setError("Add a subject before asking Ask TeamBaze to draft the update.");
      return;
    }
    setDrafting(true); setError(null); setSuccess(null);
    const audienceLabel = AUDIENCE_OPTIONS.find((option) => option.value === audience)?.label ?? "selected members";
    const response = await fetch(`/api/clubs/${clubId}/ai`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt: `Draft a concise, friendly club announcement for ${audienceLabel}. Subject: ${subject.trim()}. Return only the message body, with no greeting, subject line, markdown, claims about dates or people that were not supplied, or call to send it. This is a draft for an administrator to review.`,
      }),
    });
    const data = await response.json().catch(() => ({}));
    setDrafting(false);
    if (!response.ok) { setError(data.message ?? "Ask TeamBaze could not draft this update."); return; }
    setBody(typeof data.answer === "string" ? data.answer.trim() : "");
    setSuccess("Draft prepared by Ask TeamBaze. Review it before sending.");
  }
  const feed = <Card><div className="tb-cardhead"><div><h2>Club conversations</h2><p className="tb-dash-caption">The latest announcements shared with active club members.</p></div><Badge tone="slate">{notices.length} {notices.length === 1 ? "update" : "updates"}</Badge></div><div style={{ maxHeight: 520, overflowY: "auto" }}>{notices.length ? notices.map((notice) => <article key={notice.id} style={{ padding: "var(--d-space-sm) 0", borderBottom: "1px solid var(--tb-border-default)" }}><div className="tb-row" style={{ justifyContent: "space-between", gap: "var(--d-space-sm)" }}><strong>{notice.subject ?? "Club announcement"}</strong><small>{new Date(notice.createdAt).toLocaleString("en-GB")}</small></div><p>{notice.body}</p></article>) : <EmptyState title="No announcements yet" description="Sent club updates will appear here for members." />}</div></Card>;
  const sent = <Card><div className="tb-cardhead"><div><h2>Sent communications</h2><p className="tb-dash-caption">Each recipient is listed separately so failed or unconfigured email delivery is visible.</p></div><Badge tone="slate">{history.length} {history.length === 1 ? "delivery" : "deliveries"}</Badge></div>{canSend && history.length ? <div style={{ maxHeight: 520, overflowY: "auto" }}>{history.map((delivery) => <article key={delivery.id} style={{ padding: "var(--d-space-sm) 0", borderBottom: "1px solid var(--tb-border-default)" }}><div className="tb-row" style={{ justifyContent: "space-between", gap: "var(--d-space-sm)" }}><div><strong>{delivery.subject ?? "Club announcement"}</strong><div className="tb-dash-caption">{delivery.recipientEmail}</div></div><div className="tb-row" style={{ gap: "var(--d-space-xs)" }}><Badge tone={delivery.status === "sent" ? "mint" : delivery.status === "failed" ? "danger" : "slate"}>{delivery.status}</Badge><small>{new Date(delivery.createdAt).toLocaleString("en-GB")}</small></div></div>{delivery.lastError && <p className="tb-dash-caption" style={{ marginTop: "var(--d-space-xs)" }}>{delivery.lastError}</p>}</article>)}</div> : <EmptyState title="No email deliveries yet" description={canSend ? "Sent announcements will appear here with one status per recipient." : "Only club administrators can view delivery history."} />}</Card>;
  const compose = canSend ? <Card><div className="tb-cardhead"><div><h2>Compose an announcement</h2><p className="tb-dash-caption">Choose who should receive this update. Selected active members receive it in TeamBaze and by email.</p></div></div><form className="tb-club__form" onSubmit={send}><Select label="Audience" id="communication-audience" value={audience} onChange={(event) => setAudience(event.target.value as Audience)} options={AUDIENCE_OPTIONS} /><div className="tb-row" style={{ justifyContent: "space-between", alignItems: "center", marginTop: "calc(var(--d-space-xs) * -1)" }}><span className="tb-dash-caption" aria-live="polite">{preview.count} active recipient{preview.count === 1 ? "" : "s"}</span>{preview.sample.length > 0 && <Badge tone="periwinkle">Includes {preview.sample.join(", ")}{preview.count > preview.sample.length ? ` +${preview.count - preview.sample.length} more` : ""}</Badge>}</div><TextInput label="Subject" id="communication-subject" value={subject} onChange={(event) => setSubject(event.target.value)} placeholder="e.g. Saturday match moved" required /><div><Textarea label="Message" id="communication-body" value={body} onChange={(event) => setBody(event.target.value)} placeholder="Write the update for this audience…" required /><div className="tb-row" style={{ justifyContent: "space-between", marginTop: "var(--d-space-xs)" }}><span className="tb-dash-caption">Ask TeamBaze can prepare a draft, but it never sends anything.</span><Button type="button" variant="secondary" size="sm" loading={drafting} disabled={drafting || !subject.trim()} onClick={draftWithAi}>Draft with Ask TeamBaze</Button></div></div><Button type="submit" loading={busy} disabled={!subject.trim() || !body.trim() || preview.count === 0}>Send update</Button></form></Card> : <Card><div className="tb-cardhead"><div><h2>Compose</h2><p className="tb-dash-caption">A club administrator can compose and send announcements to active members.</p></div></div></Card>;
  return <div className="tb-page">
    <div className="tb-page__head"><div><h1>{view === "compose" ? "Compose" : view === "sent" ? "Sent" : "Conversations"}</h1><p>Every active club member has a communications feed. Follow a clear path from conversation history to a reviewed, targeted announcement.</p></div></div>
    {error && <Alert tone="danger" title="Communications unavailable">{error}</Alert>}
    {success && <Alert tone="success" title="Communication update">{success}</Alert>}
    {view === "compose" ? compose : view === "sent" ? sent : feed}
  </div>;
}
