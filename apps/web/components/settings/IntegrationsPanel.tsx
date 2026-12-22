"use client";

import * as React from "react";
import Link from "next/link";
import { Alert, Badge, Button, Card, TextInput } from "@teambaze/ui";
import type { IntegrationStatus } from "../../lib/integrations";

export function IntegrationsPanel({ clubId, canManage, statuses }: { clubId: string; canManage: boolean; statuses: IntegrationStatus[] }) {
  const [playKey, setPlayKey] = React.useState("");
  const [playClubId, setPlayClubId] = React.useState("");
  const [playConnected, setPlayConnected] = React.useState<boolean | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    fetch(`/api/clubs/${clubId}/integrations`).then((res) => res.json()).then((data) => {
      const connection = data.connections?.playcricket;
      setPlayConnected(Boolean(connection?.hasSecret));
      setPlayClubId(connection?.config?.clubId ?? "");
    }).catch(() => setPlayConnected(false));
  }, [clubId]);

  async function connectPlayCricket(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError(null); setNotice(null);
    const res = await fetch(`/api/clubs/${clubId}/integrations`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ provider: "playcricket", secret: playKey, config: { clubId: playClubId } }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) setError(data.message ?? "PlayCricket could not be connected."); else { setPlayConnected(true); setPlayKey(""); setNotice("PlayCricket connected. Imports remain read-only."); }
    setBusy(false);
  }

  async function syncPlayCricket() {
    setBusy(true); setError(null); setNotice(null);
    const res = await fetch(`/api/clubs/${clubId}/integrations/playcricket/sync`, { method: "POST" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) setError(data.message ?? "PlayCricket sync could not be completed."); else setNotice(`PlayCricket sync complete: ${data.updated ?? 0} linked result${data.updated === 1 ? "" : "s"} updated.`);
    setBusy(false);
  }

  const stripe = statuses.find((status) => status.key === "stripe");

  return <div className="tb-settings-integrations">
    {notice && <Alert tone="success" title="Integration updated">{notice}</Alert>}
    {error && <Alert tone="danger" title="Could not update integration">{error}</Alert>}
    <Card><div className="tb-cardhead"><div><h2>Stripe</h2><p className="tb-dash-caption">Connect the club&apos;s own Stripe account for live checkout and payment imports.</p></div><Badge tone={stripe?.configured ? "mint" : "slate"}>{stripe?.configured ? "Environment ready" : "Configure in Finance"}</Badge></div><Link className="tb-btn tb-btn--secondary tb-btn--md" href="/payments">Open Payments &amp; Finance</Link></Card>
    <Card><div className="tb-cardhead"><div><h2>PlayCricket</h2><p className="tb-dash-caption">Import fixtures and results from the club&apos;s PlayCricket page.</p></div><Badge tone={playConnected ? "mint" : "slate"}>{playConnected ? "Connected" : "Not connected"}</Badge></div>{canManage ? <form className="tb-auth__form" onSubmit={connectPlayCricket}><TextInput label="PlayCricket API key" id="playcricket-key" type="password" value={playKey} onChange={(e) => setPlayKey(e.target.value)} placeholder="Paste the club API key" required /><TextInput label="PlayCricket club ID" id="playcricket-club-id" value={playClubId} onChange={(e) => setPlayClubId(e.target.value)} placeholder="e.g. 7754260" required /><div className="tb-row"><Button type="submit" loading={busy} disabled={!playKey.trim() || !playClubId.trim()}>{busy ? "Connecting…" : "Connect PlayCricket"}</Button>{playConnected && <Button type="button" variant="secondary" loading={busy} onClick={syncPlayCricket}>Sync linked results</Button>}</div></form> : <p className="tb-auth__help">A club administrator can configure this connection.</p>}<p className="tb-auth__help">Linked PlayCricket scorecards refresh here; TeamBaze calculates Win, Loss or Draw from the imported scores.</p></Card>
    <Card><div className="tb-cardhead"><div><h2>Ask TeamBaze AI</h2><p className="tb-dash-caption">Use the club&apos;s own OpenAI key for a permission-scoped operations assistant.</p></div><Badge tone="slate">Club-controlled</Badge></div><Link className="tb-btn tb-btn--secondary tb-btn--md" href="/ask-ai">Configure Ask TeamBaze AI</Link></Card>
  </div>;
}
