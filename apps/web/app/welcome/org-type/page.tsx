import { Alert, Badge } from "@teambaze/ui";
import { OnboardingShell } from "../../../components/onboarding/OnboardingShell";
import { OrgTypePicker } from "./OrgTypePicker";

/* Step 0 — organisation type. Visual demo only: picking a card selects
 * nothing, saves nothing; Continue opens the illustrative club flow. */
export default function OrgTypePage() {
  return (
    <OnboardingShell>
      <a className="tb-onb__back" href="/welcome">
        ← Back to pathways
      </a>
      <div className="tb-join">
        <p className="tb-onb__stepmeta">
          <Badge tone="periwinkle">Step 1 of 5</Badge>
          <span>Organisation type · demo copy</span>
        </p>
        <h1>What are you setting up?</h1>
        <p>
          Pick the shape that matches your operation. Every option below is
          illustrative — nothing is created or billed, and League backend
          features stay marketing copy until Phase 6.
        </p>
        <div
          className="tb-onb__stepbar tb-onb__stepbar--4"
          aria-hidden="true"
        >
          <span className="tb-onb__stepbar--now" />
          <span />
          <span />
          <span />
        </div>
      </div>
      <Alert tone="info" title="Demo only — nothing is created">
        These cards are illustrative. Selecting a type saves nothing and
        creates no organisation; Continue opens the demo club setup flow.
      </Alert>
      <OrgTypePicker />
    </OnboardingShell>
  );
}
