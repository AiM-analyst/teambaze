import { Badge, Card, Chip, ProgressBar, StatCard } from "@teambaze/ui";
import { DemoBanner } from "../../../components/demo/DemoBanner";
import { AiBanner } from "../../../components/demo/AiBanner";

/* Club Admin overview — layout mirrors approved Dashboard (node 1:836).
 * Figures are the Figma sample values, labeled demo placeholders. */
export default function OverviewPage() {
  return (
    <div className="tb-page">
      <DemoBanner area="Overview" />
      <AiBanner />
      <section className="tb-kpis" aria-label="Key metrics">
        <StatCard label="Total Members" value="412" subtext="348 Active Athletes • 42 Staff • 22 Guardians" tone="mint" />
        <StatCard label="Active Teams" value="14" subtext="12 Competitive Squads • 2 Academies" tone="periwinkle" />
        <StatCard label="Upcoming Fixtures" value="9" subtext="5 Home Matches • 4 Away fixtures" />
        <StatCard label="Outstanding Fees" value="$4,850" subtext="16 Pending Invoices requiring follow-up" tone="danger" />
      </section>
      <div className="tb-split">
        <div className="tb-stack">
          <Card>
            <div className="tb-cardhead">
              <h2>Upcoming Fixtures</h2>
              <a className="tb-link" href="/fixtures">View Schedule</a>
            </div>
            <ul className="tb-list">
              <li className="tb-list__item">
                <div className="tb-list__main">
                  <p className="tb-list__title">Apex U-18 Premier vs River Plate Academy</p>
                  <p className="tb-list__sub">Premier Division Playoff Roster</p>
                </div>
                <Badge tone="mint">Confirmed</Badge>
              </li>
              <li className="tb-list__item">
                <div className="tb-list__main">
                  <p className="tb-list__title">Apex U-16 Boys vs Lonestar Select</p>
                  <p className="tb-list__sub">Youth League • Away</p>
                </div>
                <Chip tone="periwinkle">Away</Chip>
              </li>
              <li className="tb-list__item">
                <div className="tb-list__main">
                  <p className="tb-list__title">Apex Varsity Basketball vs Central Hoops</p>
                  <p className="tb-list__sub">Multi-sport program showcase</p>
                </div>
                <Badge tone="slate">Scheduled</Badge>
              </li>
            </ul>
          </Card>
          <Card>
            <div className="tb-cardhead">
              <h2>Squad Availability & Training</h2>
              <a className="tb-link" href="/calendar">Open Calendar</a>
            </div>
            <ul className="tb-list">
              <li>
                <p className="tb-list__title">Apex U-18 Premier — Tactical Training</p>
                <ProgressBar value={82} label="Squad availability 82 percent" />
              </li>
              <li>
                <p className="tb-list__title">Senior Men — Nets Training</p>
                <ProgressBar value={64} label="Squad availability 64 percent" tone="periwinkle" />
              </li>
            </ul>
          </Card>
        </div>
        <div className="tb-stack">
          <Card>
            <div className="tb-cardhead">
              <h2>Payments Overview</h2>
              <a className="tb-link" href="/payments">Open Finance</a>
            </div>
            <ProgressBar value={80} max={100} label="80 percent of expected dues collected" />
            <dl className="tb-kv">
              <dt>Collected (80%)</dt><dd>$40,300</dd>
              <dt>Expected</dt><dd>$50,500</dd>
              <dt>Registration</dt><dd>$3,400</dd>
            </dl>
          </Card>
          <Card>
            <div className="tb-cardhead">
              <h2>Recent Activity</h2>
              <a className="tb-link" href="/reports">Audit Log</a>
            </div>
            <ul className="tb-list">
              <li><p className="tb-list__sub">Marcus Vance paid $350.00 for Annual Registration.</p></li>
              <li><p className="tb-list__sub">Coach Rodriguez added U-14 Tactical Session for Friday.</p></li>
              <li><p className="tb-list__sub">Sarah Jenkins approved medical clearance for U-16 squad.</p></li>
              <li><p className="tb-list__sub">League fixture updated for Matchweek 12 kickoff time.</p></li>
              <li><p className="tb-list__sub">Liam Foster enrolled in U-12 Development Squad.</p></li>
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
