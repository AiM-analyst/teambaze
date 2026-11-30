import { Badge, Card, StatCard } from "@teambaze/ui";
import { DemoBanner } from "../../../components/demo/DemoBanner";

/* Teams & Squads demo — headings copy Figma Teams frame (node 1:2157). */
const SQUADS = [
  { name: "Senior Men (First XI)", detail: "Tue & Thu • 18:00 (Field A)", tag: "Strong", tone: "mint" as const },
  { name: "Senior Women", detail: "Mon & Wed • 18:30 (Field B)", tag: "Active", tone: "periwinkle" as const },
  { name: "U-19 Academy", detail: "Wed & Fri • 17:00 (Field A)", tag: "Academy", tone: "slate" as const },
  { name: "U-16 Development", detail: "Sat • 09:30 (Pitch 3)", tag: "Development", tone: "slate" as const },
];

export default function TeamsPage() {
  return (
    <div className="tb-page">
      <DemoBanner area="Teams & Squads" />
      <section className="tb-kpis" aria-label="Squad totals">
        <StatCard label="Squads" value="6" />
        <StatCard label="Athletes" value="114" subtext="Needs squad placement before Nov 1" tone="mint" />
        <StatCard label="Coaches" value="8" tone="periwinkle" />
      </section>
      <Card>
        <div className="tb-cardhead">
          <h2>Squads</h2>
          <span className="tb-list__sub">Training schedule per squad</span>
        </div>
        <ul className="tb-list">
          {SQUADS.map((s) => (
            <li key={s.name} className="tb-list__item">
              <div className="tb-list__main">
                <p className="tb-list__title">{s.name}</p>
                <p className="tb-list__sub">{s.detail}</p>
              </div>
              <Badge tone={s.tone}>{s.tag}</Badge>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
