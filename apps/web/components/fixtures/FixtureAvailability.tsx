"use client";

import { useState, type FormEvent } from "react";
import { Alert, Button, Card, Select } from "@teambaze/ui";
import { apiFetch } from "../../lib/member-api";

const options = [
  { value: "", label: "Choose a response" },
  { value: "available", label: "Available" },
  { value: "tentative", label: "Tentative" },
  { value: "unavailable", label: "Unavailable" },
];

export function FixtureAvailability({ clubId, fixtureId, current, open }: {
  clubId: string;
  fixtureId: string;
  current: string;
  open: boolean;
}) {
  const [saved, setSaved] = useState(current);
  const [draft, setDraft] = useState(current === "pending" ? "" : current);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || !draft || draft === saved) return;
    setBusy(true);
    setError(null);
    const result = await apiFetch<{ ok: true }>(`/api/clubs/${clubId}/fixtures/${fixtureId}/availability`, {
      method: "PUT", body: JSON.stringify({ response: draft }),
    });
    if (result.ok) setSaved(draft);
    else setError(result.error === "responses_closed" ? "Availability for this match has closed." : "Could not save. Try again.");
    setBusy(false);
  }

  return (
    <Card>
      <h2>Match availability</h2>
      <p role="status">Your response · {options.find((option) => option.value === saved)?.label ?? "Awaiting response"}</p>
      {open ? (
        <form className="tb-club__form" onSubmit={submit}>
          <Select label="Availability" id="fixture-availability" value={draft} options={options} onChange={(e) => setDraft(e.target.value)} disabled={busy} />
          {error && <Alert tone="warning" title="Availability">{error}</Alert>}
          <Button type="submit" loading={busy} disabled={!draft || draft === saved}>Save availability</Button>
        </form>
      ) : <p>Responses are closed for this fixture.</p>}
    </Card>
  );
}
