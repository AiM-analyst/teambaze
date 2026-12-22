"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Modal, Select, TextInput } from "@teambaze/ui";
import { seasonApi } from "../../lib/club-ops-api";

const STATUS_OPTIONS = [
  { value: "upcoming", label: "Upcoming" },
  { value: "active", label: "Active" },
  { value: "completed", label: "Completed" },
  { value: "archived", label: "Archived" },
];

function dateValue(value: string | null): string {
  return value ? value.slice(0, 10) : "";
}

export function SeasonRowActions({
  clubId,
  season,
  onChanged,
}: {
  clubId: string;
  season: { id: string; name: string; startDate: string | null; endDate: string | null; status: string };
  onChanged?: () => void;
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [name, setName] = React.useState(season.name);
  const [start, setStart] = React.useState(dateValue(season.startDate));
  const [end, setEnd] = React.useState(dateValue(season.endDate));
  const [status, setStatus] = React.useState(season.status);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  function openEditor() {
    setName(season.name);
    setStart(dateValue(season.startDate));
    setEnd(dateValue(season.endDate));
    setStatus(season.status);
    setError(null);
    setOpen(true);
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim() || !start || !end || end < start) {
      setError("Add a valid name and date range.");
      return;
    }
    setBusy(true);
    setError(null);
    const result = await seasonApi.update(clubId, season.id, { name: name.trim(), start, end, status });
    setBusy(false);
    if (!result.ok) {
      setError(result.error === "duplicate_season" ? "Another season already uses that name." : result.message ?? "That season could not be updated.");
      return;
    }
    setOpen(false);
    onChanged?.();
    router.refresh();
  }

  async function deleteSeason() {
    if (!window.confirm(`Delete ${season.name}? Fixtures linked to it will keep their records but lose this season label.`)) return;
    setBusy(true);
    setError(null);
    const result = await seasonApi.remove(clubId, season.id);
    setBusy(false);
    if (!result.ok) {
      setError(result.message ?? "That season could not be deleted.");
      return;
    }
    setOpen(false);
    onChanged?.();
    router.refresh();
  }

  return (
    <>
      <Button variant="secondary" onClick={openEditor}>Manage</Button>
      <Modal open={open} onClose={() => { if (!busy) setOpen(false); }} title={`Manage ${season.name}`}>
        <form className="tb-club__form" onSubmit={save}>
          <TextInput label="Season name" id={`season-name-${season.id}`} value={name} onChange={(event) => setName(event.target.value)} required maxLength={200} />
          <div className="tb-club__grid">
            <TextInput label="Starts" id={`season-start-${season.id}`} type="date" value={start} onChange={(event) => setStart(event.target.value)} required />
            <TextInput label="Ends" id={`season-end-${season.id}`} type="date" value={end} onChange={(event) => setEnd(event.target.value)} required />
          </div>
          <Select label="Status" id={`season-status-${season.id}`} value={status} onChange={(event) => setStatus(event.target.value)} options={STATUS_OPTIONS} />
          {status === "archived" && <Alert tone="info" title="Archived season">Archived seasons stay in your history and are hidden from active workflows.</Alert>}
          {error && <Alert tone="warning" title="Could not save season">{error}</Alert>}
          <div className="tb-operations-tabs">
            <Button type="button" variant="destructive" loading={busy} onClick={deleteSeason}>Delete</Button>
            <Button type="button" variant="secondary" disabled={busy} onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" loading={busy}>Save changes</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
