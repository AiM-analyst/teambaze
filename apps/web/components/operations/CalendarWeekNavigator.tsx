"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Button, Modal, TextInput } from "@teambaze/ui";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";

const DAY_MS = 86_400_000;

function addWeeks(value: string, offset: number): string {
  const date = new Date(`${value}T00:00:00Z`);
  return new Date(date.getTime() + offset * 7 * DAY_MS).toISOString().slice(0, 10);
}

function rangeLabel(start: string, end: string): string {
  const format = (value: string) => new Date(`${value}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  return `${format(start)} – ${format(end)}`;
}

export function CalendarWeekNavigator({
  weekStart,
  weekEnd,
  selectedSquad,
}: {
  weekStart: string;
  weekEnd: string;
  selectedSquad?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [date, setDate] = React.useState(weekStart);

  React.useEffect(() => setDate(weekStart), [weekStart]);

  function navigate(week: string) {
    const params = new URLSearchParams({ week });
    if (selectedSquad) params.set("squad", selectedSquad);
    router.push(`/calendar?${params.toString()}`);
  }

  function chooseDate(event: React.FormEvent) {
    event.preventDefault();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    navigate(date);
    setOpen(false);
  }

  return (
    <>
      <button className="tb-dash-select" type="button" onClick={() => navigate(addWeeks(weekStart, -1))} aria-label="Previous week">
        <ChevronLeft size={18} aria-hidden="true" />
      </button>
      <button className="tb-dash-select" type="button" onClick={() => navigate(new Date().toISOString().slice(0, 10))}>
        Today
      </button>
      <button className="tb-dash-select" type="button" onClick={() => navigate(addWeeks(weekStart, 1))} aria-label="Next week">
        <ChevronRight size={18} aria-hidden="true" />
      </button>
      <button className="tb-dash-select" type="button" onClick={() => setOpen(true)} aria-label="Choose a calendar week">
        <CalendarDays size={20} aria-hidden="true" />
        {rangeLabel(weekStart, weekEnd)}
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title="Choose calendar week">
        <form className="tb-club__form" onSubmit={chooseDate}>
          <TextInput
            id="calendar-week-date"
            label="Any date in the week"
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            required
          />
          <p className="tb-dash-caption">The calendar opens on the Monday for the date you choose.</p>
          <div className="tb-operations-tabs">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit">Open week</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
