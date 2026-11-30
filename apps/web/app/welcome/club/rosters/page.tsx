import { Badge, Button, Card } from "@teambaze/ui";
import { DemoForm } from "../../../../components/onboarding/DemoForm";
import { ClubFlow } from "../ClubShell";

const SECTIONS = [
  { name: "Football", detail: "U-12 · U-14 · U-16 · U-18 · Seniors", count: "5 squads" },
  { name: "Basketball", detail: "U-14 · U-16 · Seniors", count: "3 squads" },
  { name: "Athletics", detail: "Juniors · Seniors · Masters", count: "3 squads" },
];

/* Step 2 — Disciplines & Rosters. Static example sections, demo add form. */
export default function RostersPage() {
  return (
    <ClubFlow
      step="rosters"
      stepLabel="Step 3 of 5 · Disciplines & rosters"
      done={1}
      title="Set up disciplines & rosters"
      lede="Sections group your squads by sport. Below are example sections — adding one saves nothing."
      backHref="/welcome/club"
      backLabel="Back to club identity"
      nextHref="/welcome/club/staff"
      nextLabel="Continue to staff & access"
    >
      <Card>
        <div className="tb-cardhead">
          <h2>Example sections</h2>
          <Badge tone="mint">11 squads · demo copy</Badge>
        </div>
        <ul className="tb-club__list">
          {SECTIONS.map((s) => (
            <li key={s.name} className="tb-club__row">
              <div>
                <strong>{s.name}</strong>
                <small>{s.detail}</small>
              </div>
              <span className="tb-club__rowmeta">
                <Badge tone="slate">{s.count}</Badge>
                <span className="tb-gate__icon tb-gate__icon--alt" aria-hidden="true">
                  ✓
                </span>
              </span>
            </li>
          ))}
        </ul>
      </Card>
      <Card>
        <div className="tb-cardhead">
          <h2>Add a discipline</h2>
          <Badge tone="slate">Demo form</Badge>
        </div>
        <DemoForm label="Add discipline (demo)" className="tb-club__form">
          <p className="tb-onb__invite-sub">
            Illustrative only — submitting adds nothing and persists nowhere.
          </p>
          <Button variant="secondary" type="submit">
            Add discipline
          </Button>
        </DemoForm>
      </Card>
    </ClubFlow>
  );
}
