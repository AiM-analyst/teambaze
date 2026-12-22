"use client";

import * as React from "react";
import { Clock } from "lucide-react";
import { Button, Modal } from "@teambaze/ui";

export interface CalendarBoardEvent {
  id: string;
  title: string;
  startsAt: string;
  endsAt: string | null;
  status: string;
  teamName: string;
  kind: "training" | "fixture";
  href: string | null;
}

function timeLabel(value: string, timeZone: string) {
  return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone }).format(new Date(value));
}

function moveToDay(event: CalendarBoardEvent, dayKey: string) {
  const current = new Date(event.startsAt);
  const next = new Date(`${dayKey}T00:00:00Z`);
  next.setUTCHours(current.getUTCHours(), current.getUTCMinutes(), current.getUTCSeconds(), current.getUTCMilliseconds());
  const duration = event.endsAt ? new Date(event.endsAt).getTime() - current.getTime() : null;
  return { start: next.toISOString(), end: duration === null ? null : new Date(next.getTime() + duration).toISOString() };
}

function eventDateLabel(value: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  }).format(new Date(value));
}

export function CalendarBoard({ clubId, days, events, timeZone, canMove }: { clubId: string; days: string[]; events: CalendarBoardEvent[]; timeZone: string; canMove: boolean }) {
  const [items, setItems] = React.useState(events);
  const [dragged, setDragged] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [selected, setSelected] = React.useState<CalendarBoardEvent | null>(null);
  React.useEffect(() => setItems(events), [events]);

  async function drop(dayKey: string) {
    if (!dragged || !canMove) return;
    const item = items.find((event) => event.id === dragged);
    if (!item) return;
    const next = moveToDay(item, dayKey);
    setBusy(item.id); setError(null);
    const endpoint = item.kind === "training" ? `/api/clubs/${clubId}/training` : `/api/clubs/${clubId}/fixtures/${item.id}`;
    const body = item.kind === "training" ? { sessionId: item.id, start: next.start, end: next.end } : { scheduledAt: next.start };
    const response = await fetch(endpoint, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    setBusy(null);
    if (!response.ok) { setError("This event could not be moved. Try again or open the event details."); return; }
    setItems((previous) => previous.map((event) => event.id === item.id ? { ...event, startsAt: next.start, endsAt: next.end } : event));
    setDragged(null);
  }

  return <>
    {error && <p className="tb-field-error" role="alert">{error}</p>}
    <div className="tb-cal-grid">
      {days.map((dayKey) => {
        const date = new Date(`${dayKey}T00:00:00Z`);
        const dayEvents = items.filter((event) => new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date(event.startsAt)) === dayKey);
        return <div className="tb-cal-day" key={dayKey} onDragOver={(event) => { if (canMove) event.preventDefault(); }} onDrop={() => void drop(dayKey)}>
          <div className="tb-cal-day__head"><span className="tb-cal-day__dow">{date.toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" })}</span><span className="tb-cal-day__num">{date.getUTCDate()}</span></div>
          <div className="tb-cal-day__body">{dayEvents.length === 0 ? <span className="tb-cal-day__empty">{canMove ? "Drop events here" : "—"}</span> : dayEvents.map((event) => <div className="tb-cal-chip" key={event.id} draggable={canMove} role="button" tabIndex={0} onDragStart={() => setDragged(event.id)} onClick={() => setSelected(event)} onKeyDown={(keyboardEvent) => { if (keyboardEvent.key === "Enter" || keyboardEvent.key === " ") { keyboardEvent.preventDefault(); setSelected(event); } }} title={canMove ? "Click for details or drag to move" : "Click for details"} style={{ opacity: busy === event.id ? 0.6 : 1, cursor: "pointer" }}><span className="tb-cal-chip__time"><Clock size={13} aria-hidden />{timeLabel(event.startsAt, timeZone)}</span><span className="tb-cal-chip__title">{event.title}</span><span className="tb-cal-chip__team">{event.teamName}</span></div>)}</div>
        </div>;
      })}
    </div>
    <Modal open={Boolean(selected)} onClose={() => setSelected(null)} title={selected?.title ?? "Calendar event"}>
      {selected && <>
        <dl className="tb-cal-event-details">
          <div><dt>Type</dt><dd>{selected.kind === "fixture" ? "Match" : "Training"}</dd></div>
          <div><dt>Squad</dt><dd>{selected.teamName}</dd></div>
          <div><dt>Starts</dt><dd>{eventDateLabel(selected.startsAt, timeZone)}</dd></div>
          <div><dt>Ends</dt><dd>{selected.endsAt ? eventDateLabel(selected.endsAt, timeZone) : "Not set"}</dd></div>
          <div><dt>Status</dt><dd>{selected.status}</dd></div>
        </dl>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--d-space-sm)", alignItems: "center" }}>
          {selected.href && <a className="tb-link" href={selected.href}>Open fixture</a>}
          <Button variant="secondary" onClick={() => setSelected(null)}>Close</Button>
        </div>
      </>}
    </Modal>
  </>;
}
