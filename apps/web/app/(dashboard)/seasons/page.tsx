import { Badge, Card, Table } from "@teambaze/ui";
import { DemoBanner } from "../../../components/demo/DemoBanner";

/* Seasons demo — windows copy Figma Seasons frame (1:4616 sample ranges). */
interface SeasonRow { name: string; window: string; status: string; tone: "mint" | "periwinkle" | "slate"; }

const ROWS: Array<SeasonRow> = [
  { name: "2025/26 Season", window: "Sep 1, 2025 – May 30, 2026 • Matchweek 18 of 26", status: "Active", tone: "mint" },
  { name: "Winter Academy", window: "Nov 15, 2025 – Mar 22, 2026 • Round 10 of 18", status: "Rosters Locked", tone: "periwinkle" },
  { name: "Summer League", window: "Apr 15, 2026 – Aug 30, 2026", status: "Draft", tone: "slate" },
  { name: "2026/27 Season", window: "Sep 1, 2026 – May 31, 2027 • Opens Mar 1, 2026", status: "Planned", tone: "slate" },
];

export default function SeasonsPage() {
  return (
    <div className="tb-page">
      <DemoBanner area="Seasons" />
      <Table<SeasonRow>
        caption="Seasons (sample rows)"
        columns={[
          { key: "name", header: "Season", render: (r) => r.name },
          { key: "window", header: "Window", render: (r) => r.window },
          { key: "status", header: "Status", render: (r) => <Badge tone={r.tone}>{r.status}</Badge> },
        ]}
        rows={ROWS}
        getRowId={(r) => r.name}
      />
      <Card>
        <div className="tb-cardhead"><h2>Automation notes</h2></div>
        <ul className="tb-list">
          <li><p className="tb-list__sub">When the registration window closes: lock roster changes and dispatch notices.</p></li>
          <li><p className="tb-list__sub">Exports: standardized CSV/PDF packages for governing-body audits.</p></li>
        </ul>
      </Card>
    </div>
  );
}
