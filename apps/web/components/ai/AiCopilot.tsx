"use client";

import * as React from "react";
import { Alert, Button, Card, TextInput } from "@teambaze/ui";

export function AiCopilot({ clubId, canManage }: { clubId: string; canManage: boolean }) {
  const [prompt, setPrompt] = React.useState("");
  const [answer, setAnswer] = React.useState<string | null>(null);
  const [openAiKey, setOpenAiKey] = React.useState("");
  const [configured, setConfigured] = React.useState<boolean | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    fetch(`/api/clubs/${clubId}/integrations`).then((res) => res.json()).then((data) => setConfigured(Boolean(data.connections?.openai?.hasSecret))).catch(() => setConfigured(false));
  }, [clubId]);

  async function saveKey(event: React.FormEvent) {
    event.preventDefault(); setSaving(true); setError(null);
    const res = await fetch(`/api/clubs/${clubId}/integrations`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ provider: "openai", secret: openAiKey }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) setError(data.message ?? "The OpenAI key could not be saved."); else { setConfigured(true); setOpenAiKey(""); }
    setSaving(false);
  }

  async function ask(event: React.FormEvent) {
    event.preventDefault(); if (!prompt.trim() || busy) return;
    setBusy(true); setError(null); setAnswer(null);
    const res = await fetch(`/api/clubs/${clubId}/ai`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) setError(data.message ?? "The assistant could not answer."); else setAnswer(data.answer ?? null);
    setBusy(false);
  }

  return (
    <>
      {canManage && configured === false && <Card><div className="tb-cardhead"><div><h2>Connect your OpenAI key</h2><p className="tb-dash-caption">Your club key is encrypted before it is stored and is only used for this club&apos;s assistant.</p></div></div><form className="tb-auth__form" onSubmit={saveKey}><TextInput label="OpenAI API key" id="club-openai-key" type="password" value={openAiKey} onChange={(e) => setOpenAiKey(e.target.value)} placeholder="sk-…" required /><Button type="submit" disabled={!openAiKey.trim()} loading={saving}>{saving ? "Saving…" : "Connect OpenAI"}</Button></form></Card>}
      {configured === true && <Alert tone="success" title="OpenAI connected">Ask TeamBaze can now answer from this club&apos;s permission-scoped operational summary.</Alert>}
      {error && <Alert tone="danger" title="Ask TeamBaze">{error}</Alert>}
      <form className="tb-dash-copilot__inputrow" onSubmit={ask}>
        <input className="tb-dash-copilot__input" type="text" placeholder={configured ? "Ask about members, fixtures, teams or payments…" : "Connect an OpenAI key to enable the assistant"} aria-label="Ask TeamBaze" value={prompt} onChange={(e) => setPrompt(e.target.value)} disabled={configured !== true || busy} />
        <button className="tb-dash-copilot__send" type="submit" aria-label="Send" disabled={configured !== true || busy || !prompt.trim()}>↑</button>
      </form>
      {answer && <Card><h2>TeamBaze answer</h2><p style={{ whiteSpace: "pre-wrap" }}>{answer}</p></Card>}
    </>
  );
}
