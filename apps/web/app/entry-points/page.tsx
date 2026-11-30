import { Badge, Card } from "@teambaze/ui";
import { DemoBanner } from "../../components/demo/DemoBanner";

/* Dual-entry explainer (AD-002): static visual, no auth built. */
export default function EntryPointsPage() {
  return (
    <div className="tb-landing">
      <main className="tb-section" style={{ maxWidth: "56rem" }}>
        <DemoBanner area="Dual entry points" />
        <Badge tone="mint">One application · Two entry points · Same identity</Badge>
        <h1>How everyone reaches the same TeamBaze</h1>
        <p className="tb-section__sub">
          Both routes below sign into the same shared application. No separate
          accounts, no duplicate apps — authentication is illustrative only and
          not implemented in this demo.
        </p>
        <div className="tb-stack">
          <Card>
            <div className="tb-cardhead"><h2>A · Central portal — teambase.co.uk</h2><Badge tone="periwinkle">Admin route</Badge></div>
            <ol className="tb-list">
              <li><p className="tb-list__sub">1. Club Admin visits teambase.co.uk and signs in centrally.</p></li>
              <li><p className="tb-list__sub">2. Selects their authorised club (e.g. Apex Athletic Club).</p></li>
              <li><p className="tb-list__sub">3. TeamBaze resolves membership → roles → permissions.</p></li>
              <li><p className="tb-list__sub">4. Opens the same Club Admin workspace (<a href="/overview">view demo workspace</a>).</p></li>
            </ol>
          </Card>
          <Card>
            <div className="tb-cardhead"><h2>B · Club website — e.g. luditecricketclub.co.uk</h2><Badge tone="mint">Club route</Badge></div>
            <ol className="tb-list">
              <li><p className="tb-list__sub">1. Club Admin visits the club website and selects Login.</p></li>
              <li><p className="tb-list__sub">2. Authenticates through the club-branded experience (same identity).</p></li>
              <li><p className="tb-list__sub">3. Club context is already known from the verified domain.</p></li>
              <li><p className="tb-list__sub">4. Opens the same Club Admin workspace (<a href="/overview">view demo workspace</a>).</p></li>
            </ol>
          </Card>
          <Card>
            <div className="tb-cardhead"><h2>C · Other club users</h2><Badge tone="slate">Role routing</Badge></div>
            <ol className="tb-list">
              <li><p className="tb-list__sub">1. Coaches, players, parents, fans enter through the club website.</p></li>
              <li><p className="tb-list__sub">2. Same sign-in, same identity — membership and roles resolved per club.</p></li>
              <li><p className="tb-list__sub">3. Each user lands in their own role workspace (coach, player, parent…). Role workspaces arrive in Phase 3; this demo shows the Club Admin workspace only.</p></li>
            </ol>
          </Card>
        </div>
      </main>
    </div>
  );
}
