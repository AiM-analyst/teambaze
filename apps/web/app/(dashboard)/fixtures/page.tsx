import { Alert, Badge, Card, Table } from "@teambaze/ui";
import { DemoBanner } from "../../../components/demo/DemoBanner";

/* Fixtures & matchday demo — briefing copy from Figma Fixtures frame (1:3719). */
interface FixtureRow { match: string; detail: string; status: string; tone: "mint" | "periwinkle" | "slate" | "warning"; }

const ROWS: Array<FixtureRow> = [
  { match: "TeamBaze CC vs Lagos Lions", detail: "Home • 7 Matches", status: "Confirmed", tone: "mint" },
  { match: "Apex U-18 Premier vs River Plate Academy", detail: "Playoff roster", status: "Scheduled", tone: "slate" },
  { match: "Apex U-16 Boys vs Lonestar Select", detail: "Away • 12 Matches", status: "Pending Lock", tone: "warning" },
];

export default function FixturesPage() {
  return (
    <div className="tb-page">
      <DemoBanner area="Fixtures & Results" />
      <Alert tone="warning" title="Matchday Medical Alert">
        Sample briefing note for the demo: verify clearances before publishing results.
      </Alert>
      <Card>
        <div className="tb-cardhead">
          <h2>Matchday Logistics & Protocols</h2>
          <Badge tone="periwinkle">Briefing</Badge>
        </div>
        <dl className="tb-kv">
          <dt>Arrival & warmup</dt><dd>09:00 AM sharp — 90 mins before coin toss (10:00 AM)</dd>
          <dt>Team kit & balls</dt><dd>Home Emerald Whites • 2x Kookaburra White Balls allocated</dd>
          <dt>Officials</dt><dd>Roland Hayes (Lead) • Contact: +1 512-555-0199</dd>
          <dt>Ground conditions</dt><dd>Clear, 24°C • Firm Dry Pitch • 68m Boundary</dd>
        </dl>
      </Card>
      <Table<FixtureRow>
        caption="Fixtures (sample rows)"
        columns={[
          { key: "match", header: "Fixture", render: (r) => r.match },
          { key: "detail", header: "Competition", render: (r) => r.detail },
          { key: "status", header: "Status", render: (r) => <Badge tone={r.tone}>{r.status}</Badge> },
        ]}
        rows={ROWS}
        getRowId={(r) => r.match}
      />
    </div>
  );
}
