import { Badge, Card } from "@teambaze/ui";
import { DemoBanner } from "../../../components/demo/DemoBanner";

/* Website management demo — items copy Figma Website frame (1:8800). */
const PAGES = [
  { name: "About the Club", updated: "3 days ago", by: "Alex Morgan" },
  { name: "Teams & Squads", updated: "Yesterday", by: "Coach Ahmed" },
  { name: "Fixtures & Results", updated: "Auto-updated", by: "System Sync" },
  { name: "Membership & Join", updated: "5 days ago", by: "Alex Morgan" },
  { name: "Club News & Reports", updated: "18 hours ago", by: "System Sync" },
  { name: "Contact & Ground Location", updated: "1 week ago", by: "Alex Morgan" },
];

export default function WebsitePage() {
  return (
    <div className="tb-page">
      <DemoBanner area="Website" />
      <Card>
        <div className="tb-cardhead"><h2>cricket.ludditescc.co.uk</h2><Badge tone="mint">CDN Edge Active • SSL Valid</Badge></div>
        <p className="tb-list__sub">Home of Yorkshire Premier Cricket. — sample site tagline from Figma.</p>
      </Card>
      <Card>
        <div className="tb-cardhead"><h2>Site content & media vault</h2><span className="tb-list__sub">7 active club pages</span></div>
        <ul className="tb-list">
          {PAGES.map((p) => (
            <li key={p.name} className="tb-list__item">
              <div className="tb-list__main">
                <p className="tb-list__title">{p.name}</p>
                <p className="tb-list__sub">{p.updated} • {p.by}</p>
              </div>
              <Badge tone="slate">Published</Badge>
            </li>
          ))}
        </ul>
      </Card>
      <Card>
        <div className="tb-cardhead"><h2>Design & identity</h2><Badge tone="slate">Demo — no editor</Badge></div>
        <p className="tb-list__sub">Control colors, typography tokens, crest monogram, and sponsor carousel across breakpoints.</p>
      </Card>
    </div>
  );
}
