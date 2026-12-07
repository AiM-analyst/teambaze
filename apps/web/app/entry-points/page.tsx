import { Badge, Card } from "@teambaze/ui";

/* Entry routes: both entry points share one identity and one workspace. */
export default function EntryPointsPage() {
  return (
    <div className="tb-landing">
      <main className="tb-section" style={{ maxWidth: "56rem" }}>
        <Badge tone="mint">One application · Two entry points · Same identity</Badge>
        <h1>How everyone reaches the same TeamBaze</h1>
        <p className="tb-section__sub">
          Both routes below sign into the same shared application. There are no
          separate accounts and no duplicate apps.
        </p>
        <div className="tb-stack">
          <Card>
            <div className="tb-cardhead"><h2>A · Central portal</h2><Badge tone="periwinkle">Admin route</Badge></div>
            <ol className="tb-list">
              <li><p className="tb-list__sub">1. A club administrator signs in centrally.</p></li>
              <li><p className="tb-list__sub">2. Selects the club they are authorised for.</p></li>
              <li><p className="tb-list__sub">3. TeamBaze resolves membership, roles and permissions.</p></li>
              <li><p className="tb-list__sub">4. Opens the Club Admin workspace (<a href="/overview">view workspace</a>).</p></li>
            </ol>
          </Card>
          <Card>
            <div className="tb-cardhead"><h2>B · Club website</h2><Badge tone="mint">Club route</Badge></div>
            <ol className="tb-list">
              <li><p className="tb-list__sub">1. A club administrator visits the club website and selects Login.</p></li>
              <li><p className="tb-list__sub">2. Authenticates through the club-branded experience with the same identity.</p></li>
              <li><p className="tb-list__sub">3. Club context is resolved from the verified domain.</p></li>
              <li><p className="tb-list__sub">4. Opens the Club Admin workspace (<a href="/overview">view workspace</a>).</p></li>
            </ol>
          </Card>
          <Card>
            <div className="tb-cardhead"><h2>C · Other club users</h2><Badge tone="slate">Role routing</Badge></div>
            <ol className="tb-list">
              <li><p className="tb-list__sub">1. Coaches, players, parents and fans sign in through the club route.</p></li>
              <li><p className="tb-list__sub">2. Same sign-in, same identity — membership and roles are resolved per club.</p></li>
              <li><p className="tb-list__sub">3. Each user lands in their own role workspace.</p></li>
            </ol>
          </Card>
        </div>
      </main>
    </div>
  );
}
