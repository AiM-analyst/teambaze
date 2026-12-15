"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Modal, Select, TextInput } from "@teambaze/ui";
import { Plus } from "lucide-react";
import { apiFetch } from "../../lib/member-api";

export function ScheduleCreate({ clubId, kind, squads = [] }: {
  clubId: string;
  kind: "seasons" | "training";
  squads?: { id: string; name: string }[];
}) {
  const training = kind === "training";
  const action = training ? "Schedule training" : "Create season";
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const router = useRouter();

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const start = String(data.get("start"));
    const end = String(data.get("end"));
    if (!start || !end || (training ? end <= start : end < start)) {
      setError(training ? "End time must be after the start." : "End date must be on or after the start.");
      return;
    }
    setBusy(true);
    setError("");
    const response = await apiFetch(`/api/clubs/${clubId}/${kind}`, { method: "POST", body: JSON.stringify({
      name: data.get("title"),
      start: training ? new Date(start).toISOString() : start,
      end: training ? new Date(end).toISOString() : end,
      teamId: data.get("teamId"),
      status: data.get("status"),
    }) });
    setBusy(false);
    if (!response.ok) {
      setError(response.error === "duplicate_season" ? "A season already uses that name." : "Could not save. Check the details and try again.");
      return;
    }
    setOpen(false);
    setNotice(training ? "Training session scheduled." : "Season created.");
    router.refresh();
  }

  return (
    <>
      <Button onClick={() => { setError(""); setNotice(""); setOpen(true); }}><Plus size={17} aria-hidden />{action}</Button>
      {notice && <span role="status">{notice}</span>}
      <Modal open={open} onClose={() => { if (!busy) setOpen(false); }} title={action}>
        <form className="tb-club__form" onSubmit={save}>
          <TextInput id={`${kind}-title`} name="title" label={training ? "Session title" : "Season name"} required maxLength={200} />
          <div className="tb-club__grid">
            <TextInput id={`${kind}-start`} name="start" label="Starts" type={training ? "datetime-local" : "date"} required />
            <TextInput id={`${kind}-end`} name="end" label="Ends" type={training ? "datetime-local" : "date"} required />
          </div>
          {!training && <Select id="season-status" name="status" label="Season status" options={[{value:"upcoming",label:"Upcoming"},{value:"active",label:"Active"},{value:"completed",label:"Completed"}]} />}
          {training && <Select id="training-squad" name="teamId" label="Training squad"
            options={[{ value: "", label: "All squads" }, ...squads.map((team) => ({ value: team.id, label: team.name }))]} />}
          {training && <p className="tb-dash-caption">Times use your device’s time zone.</p>}
          {error && <Alert tone="warning" title={error} />}
          <div className="tb-operations-tabs">
            <Button type="button" variant="secondary" disabled={busy} onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" loading={busy}>{training ? "Save training" : "Save season"}</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
