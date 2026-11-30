import { Badge, Card, Select, TextInput } from "@teambaze/ui";
import { DemoForm } from "../../../components/onboarding/DemoForm";
import { ClubFlow } from "./ClubShell";

/* Step 1 — Club Identity. Demo copy: Apex Athletic Club, Austin Texas. */
export default function ClubIdentityPage() {
  return (
    <ClubFlow
      step="identity"
      stepLabel="Step 2 of 5 · Club identity"
      done={0}
      title="Tell us about your club"
      lede="Name, home ground, and brand — shown on member invites, fixtures, and the public site. All copy here is illustrative."
      backHref="/welcome/org-type"
      backLabel="Back to organisation type"
      nextHref="/welcome/club/rosters"
      nextLabel="Continue to disciplines & rosters"
    >
      <DemoForm label="Club identity (demo)" className="tb-club__form">
        <div className="tb-club__grid">
          <TextInput
            label="Club name"
            id="club-name"
            name="club-name"
            placeholder="e.g. Apex Athletic Club"
            defaultValue="Apex Athletic Club"
            hint="Appears on invites, fixtures, and the club site (demo copy)"
          />
          <TextInput
            label="Short code"
            id="club-code"
            name="club-code"
            placeholder="e.g. APEX"
            defaultValue="APEX"
            hint="3–6 letters for fixtures and tables (demo copy)"
          />
        </div>
        <div className="tb-club__grid">
          <TextInput
            label="Home ground / city"
            id="club-city"
            name="club-city"
            placeholder="e.g. Austin, Texas"
            defaultValue="Austin, Texas"
          />
          <Select
            label="Primary sport"
            id="club-sport"
            name="club-sport"
            options={[
              { value: "multi", label: "Multi-sport" },
              { value: "football", label: "Football" },
              { value: "basketball", label: "Basketball" },
              { value: "cricket", label: "Cricket" },
              { value: "rugby", label: "Rugby" },
            ]}
            defaultValue="multi"
          />
        </div>
        <Card className="tb-onb__why">
          <span className="tb-gate__icon" aria-hidden="true">
            ✓
          </span>
          <div>
            <h2>Why identity matters (demo copy)</h2>
            <p>
              A verified identity unlocks the club website, branded invites,
              and payment payouts. Verification itself is not built — this
              panel is descriptive copy only.
            </p>
          </div>
        </Card>
      </DemoForm>
      <Card>
        <div className="tb-cardhead">
          <h2>Brand preview</h2>
          <Badge tone="mint">Illustrative</Badge>
        </div>
        <div className="tb-scenario__club">
          <span className="tb-gate__icon" aria-hidden="true">
            A
          </span>
          <div>
            <h3>Apex Athletic Club · APEX</h3>
            <p>Austin, Texas • Multi-sport • Tier 1 Club (demo copy)</p>
          </div>
        </div>
      </Card>
    </ClubFlow>
  );
}
