"use client";

import * as React from "react";
import { Alert, Badge, Button, Card, TextInput } from "@teambaze/ui";
import { DemoForm } from "../../../components/onboarding/DemoForm";

const SPORTS = ["All Sports", "Football", "Basketball", "Cricket", "Rugby", "Athletics"];

/* Join method tabs. Client component owns its panels internally so the
 * page stays a Server Component (no JSX crosses the boundary). */
export function JoinTabs() {
  const [method, setMethod] = React.useState<"code" | "directory">("code");
  const [sport, setSport] = React.useState("All Sports");
  return (
    <Card className="tb-join__card">
      <div role="tablist" aria-label="Join methods" className="tb-join__filters">
        <Button
          variant={method === "code" ? "secondary" : "ghost"}
          size="sm"
          role="tab"
          aria-selected={method === "code"}
          onClick={() => setMethod("code")}
        >
          Invitation Code
        </Button>
        <Button
          variant={method === "directory" ? "secondary" : "ghost"}
          size="sm"
          role="tab"
          aria-selected={method === "directory"}
          onClick={() => setMethod("directory")}
        >
          Organisation Directory
        </Button>
        <span className="tb-join__enc">
          ✓ End-to-End Encrypted Verification (demo copy)
        </span>
      </div>
      {method === "code" ? (
        <div role="tabpanel">
          <Alert tone="info" title="Demo only — no code is checked">
            Submitting verifies nothing and requests no access. Codes,
            links, and matches below are illustrative copy.
          </Alert>
          <DemoForm label="Join by invitation code (demo)" className="tb-join__code">
            <TextInput
              label="Organisation Access Code"
              id="join-code"
              name="code"
              placeholder="e.g. TB-8924-OAK"
              hint="Format: TB-XXXX-XXX. Invitation codes are sent by your club director or athletic manager (demo copy)."
              autoComplete="off"
            />
            <Button variant="primary" fullWidth type="submit">
              Verify Code &amp; Join
            </Button>
          </DemoForm>
          <div className="tb-join__linkrow">
            <div>
              <p>
                <strong>Have a direct onboarding invite link?</strong>
              </p>
              <p className="tb-onb__invite-sub">
                Paste the full invitation URL received from staff
                administration.
              </p>
            </div>
            <DemoForm label="Claim invite link (demo)">
              <TextInput
                label="Invite link"
                id="join-link"
                name="link"
                placeholder="https://teambaze.io/invite/…"
              />
              <Button variant="secondary" type="submit">
                Claim Link
              </Button>
            </DemoForm>
          </div>
        </div>
      ) : (
        <div role="tabpanel">
          <Alert tone="info" title="Demo only — directory not yet wired">
            Search and filters are illustrative. The entries below are static
            example copy, not live registry data.
          </Alert>
          <DemoForm label="Search directory (demo)">
            <TextInput
              label="Search organisations"
              id="join-search"
              name="q"
              placeholder="Search by name, crest, or city (e.g. Apex Multi-Sport Academy, Austin)…"
              autoComplete="off"
            />
            <div className="tb-join__filters" aria-label="Filter by sport">
              <span>Filter:</span>
              {SPORTS.map((s) => (
                <Button
                  key={s}
                  variant={sport === s ? "secondary" : "ghost"}
                  size="sm"
                  aria-pressed={sport === s}
                  onClick={() => setSport(s)}
                >
                  {s}
                </Button>
              ))}
            </div>
          </DemoForm>
          <ul className="tb-join__scenarios">
            <li>
              <Card className="tb-scenario">
                <p>
                  <Badge tone="mint">✓ Verified Organisation Found</Badge>
                </p>
                <div className="tb-scenario__club">
                  <span className="tb-gate__icon" aria-hidden="true">
                    A
                  </span>
                  <div>
                    <h3>Apex Athletic Academy ✓</h3>
                    <p>
                      Austin, Texas • 18 Rostered Squads • Metro Youth Premier
                      League • Tier 1 Club
                    </p>
                    <p>Director Marcus Vance • Active Roster Governance</p>
                  </div>
                </div>
                <p className="tb-scenario__notice">
                  Joining as <strong>Coach / Staff Member</strong>.
                  Administrator approval is strictly required before youth
                  athlete medical records and schedules are revealed.
                </p>
                <DemoForm label="Request access to Apex Athletic (demo)">
                  <Button variant="primary" fullWidth type="submit">
                    Request Access to Apex Athletic
                  </Button>
                </DemoForm>
              </Card>
            </li>
          </ul>
        </div>
      )}
    </Card>
  );
}

/* Static verification-state showcase: success, invalid-code, and expired
 * states from the supplied design, rendered as illustrative copy. */
export function VerifyStates() {
  return (
    <div className="tb-join__scenarios">
      <Card className="tb-scenario">
        <p>
          <Badge tone="mint">✓ Verified Organisation Found</Badge>
          <span className="tb-onb__invite-sub"> Match ID: TB-8924</span>
        </p>
        <div className="tb-scenario__club">
          <span className="tb-gate__icon" aria-hidden="true">
            A
          </span>
          <div>
            <h3>Apex Athletic Academy ✓</h3>
            <p>
              Austin, Texas • 18 Rostered Squads • Metro Youth Premier League
              • Tier 1 Club
            </p>
          </div>
        </div>
        <p className="tb-scenario__notice">
          Joining as <strong>Coach / Staff Member</strong>. Administrator
          approval is strictly required before youth athlete medical records
          and schedules are revealed.
        </p>
        <DemoForm label="Request access (demo)">
          <Button variant="primary" fullWidth type="submit">
            Request Access to Apex Athletic
          </Button>
        </DemoForm>
      </Card>
      <Card className="tb-scenario">
        <p>
          <Badge tone="danger">Code Lookup Error</Badge>
          <span className="tb-onb__invite-sub"> HTTP 404_NOT_FOUND</span>
        </p>
        <p>
          <strong>Invalid Registration Key.</strong> Code{" "}
          <code>TB-0000-XYZ</code> was not found in the athletic registry.
          Verify the identifier with your squad manager.
        </p>
        <p className="tb-onb__invite-sub">
          Check spam folder or email invite •{" "}
          <a href="/welcome/join">Request New Invite →</a>
        </p>
      </Card>
      <Card className="tb-scenario">
        <p>
          <Badge tone="warning">Invitation Expired (48h Window Passed)</Badge>
          <span className="tb-onb__invite-sub"> Riverside FC U-16</span>
        </p>
        <p>
          <strong>Security Window Elapsed.</strong> The invitation token
          issued for <strong>Riverside FC U-16 Squad</strong> lapsed due to
          institutional safeguarding regulations.
        </p>
        <DemoForm label="Request re-issuance (demo)">
          <Button variant="ghost" type="submit">
            Request Re-issuance
          </Button>
        </DemoForm>
      </Card>
    </div>
  );
}
