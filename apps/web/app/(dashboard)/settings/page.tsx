import { Badge, Card, Tabs } from "@teambaze/ui";
import { DemoBanner } from "../../../components/demo/DemoBanner";

/* Club settings & profile demo — fields copy Figma Settings frame (1:7083). */
export default function SettingsPage() {
  return (
    <div className="tb-page">
      <DemoBanner area="Settings" />
      <Tabs
        label="Club settings sections"
        tabs={[
          {
            id: "profile",
            label: "Club Profile",
            panel: (
              <Card>
                <div className="tb-cardhead"><h2>Configuration Vault</h2><Badge tone="slate">Read-only demo</Badge></div>
                <dl className="tb-kv">
                  <dt>Official name</dt><dd>Apex Athletic Club</dd>
                  <dt>Short code</dt><dd>TeamBaze CC</dd>
                  <dt>Headquarters</dt><dd>Austin, TX, United States</dd>
                  <dt>Contact</dt><dd>admin@apexathletics.org • +1 (512) 555-0199</dd>
                  <dt>Portal URL</dt><dd>https://apexathletic.club</dd>
                  <dt>Currency</dt><dd>British Pounds (£ / GBP)</dd>
                </dl>
              </Card>
            ),
          },
          {
            id: "roles",
            label: "Roles",
            panel: (
              <Card>
                <div className="tb-cardhead"><h2>Role directory</h2></div>
                <ul className="tb-list">
                  <li><p className="tb-list__title">Club Administrator</p><p className="tb-list__sub">Fixtures, transfers, compliance, general operations.</p></li>
                  <li><p className="tb-list__title">Finance Manager</p><p className="tb-list__sub">Dues invoicing, refunds, sponsor ledgers.</p></li>
                  <li><p className="tb-list__title">Team Manager</p><p className="tb-list__sub">Transport, availability logging, parent comms.</p></li>
                  <li><p className="tb-list__title">Member / Athlete</p><p className="tb-list__sub">Schedule, check-in, dues portal.</p></li>
                  <li><p className="tb-list__title">Club Owner</p><p className="tb-list__sub">Legal entity, Stripe credentials, master payouts.</p></li>
                </ul>
              </Card>
            ),
          },
        ]}
      />
    </div>
  );
}
