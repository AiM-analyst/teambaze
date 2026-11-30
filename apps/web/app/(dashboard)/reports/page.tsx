import { Badge, Card, Select, StatCard, Table } from "@teambaze/ui";
import { DemoBanner } from "../../../components/demo/DemoBanner";

/* Reports & analytics demo — labels copy Figma Reports frame (1:6206). */
interface Row { report: string; period: string; status: string; tone: "mint" | "periwinkle" | "slate"; }

const ROWS: Array<Row> = [
  { report: "Financial & Dues Audit", period: "Q4 MTD (Oct 1 – Oct 24, 2026)", status: "Ready", tone: "mint" },
  { report: "Attendance Trends", period: "All Squads (Club-Wide Aggregate)", status: "Draft", tone: "slate" },
  { report: "Q4 Cashflow Projection", period: "All Squads (Club-Wide Aggregate)", status: "In Review", tone: "periwinkle" },
];

export default function ReportsPage() {
  return (
    <div className="tb-page">
      <DemoBanner area="Reports & Analytics" />
      <section className="tb-kpis" aria-label="Headline metrics">
        <StatCard label="Collection Rate" value="79.3%" subtext="£148,500 collected" tone="mint" />
        <StatCard label="YoY Cash Buffer" value="+24.8%" subtext="£64,200 held" tone="periwinkle" />
        <StatCard label="Sessions Tracked" value="214" subtext="182 sessions • 94% coverage" />
      </section>
      <Card>
        <div className="tb-cardhead"><h2>Build a report</h2><Badge tone="slate">Demo — no export</Badge></div>
        <div className="tb-row">
          <Select id="demo-report" label="Report category" options={[{ value: "audit", label: "Financial & Dues Audit" }]} defaultValue="audit" />
          <Select id="demo-period" label="Reporting period" options={[{ value: "q4", label: "Q4 MTD (Oct 1 – Oct 24, 2026)" }]} defaultValue="q4" />
          <Select id="demo-squad" label="Squad filter" options={[{ value: "all", label: "All Squads (Club-Wide Aggregate)" }]} defaultValue="all" />
        </div>
      </Card>
      <Table<Row>
        caption="Reports (sample rows)"
        columns={[
          { key: "report", header: "Report", render: (r) => r.report },
          { key: "period", header: "Period", render: (r) => r.period },
          { key: "status", header: "Status", render: (r) => <Badge tone={r.tone}>{r.status}</Badge> },
        ]}
        rows={ROWS}
        getRowId={(r) => r.report}
      />
    </div>
  );
}
