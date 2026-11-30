import { Alert, Badge, Card } from "@teambaze/ui";
import { OnboardingShell } from "../../../components/onboarding/OnboardingShell";
import { JoinTabs, VerifyStates } from "./JoinTabs";

/* Join flow — dual method demo. Tabs own their state client-side; this page
 * stays a Server Component. Nothing is verified, searched, or requested. */
export default function JoinPage() {
  return (
    <OnboardingShell>
      <a className="tb-onb__back" href="/welcome">
        ← Back to pathways
      </a>
      <div className="tb-join">
        <p className="tb-onb__stepmeta">
          <Badge tone="slate">Join path</Badge>
          <span>Coaches &amp; operations · demo copy</span>
        </p>
        <h1>Join an existing organisation</h1>
        <p>
          Connect with an invitation code or find your club in the directory.
          Both methods below are illustrative — nothing is verified and no
          request is sent.
        </p>
        <div
          className="tb-onb__stepbar tb-onb__stepbar--4"
          aria-hidden="true"
        >
          <span className="tb-onb__stepbar--done" />
          <span className="tb-onb__stepbar--now" />
          <span />
          <span />
        </div>
      </div>
      <JoinTabs />
      <section aria-label="Verification examples">
        <h2 className="tb-type__title">What verification looks like</h2>
        <p className="tb-onb__invite-sub">
          Illustrative states from the supplied design — success, unknown code,
          and expired invitation.
        </p>
        <VerifyStates />
      </section>
      <Card className="tb-safe">
        <span className="tb-gate__icon" aria-hidden="true">
          ✓
        </span>
        <div>
          <h2>Safeguarding &amp; security (demo copy)</h2>
          <p>
            Invitation codes expire after 48 hours and are single-use. New
            members join as pending until an administrator approves access —
            youth athlete records stay hidden until approval. Nothing on this
            page enforces any of this; it is descriptive copy only.
          </p>
        </div>
      </Card>
      <Alert tone="info" title="Demo only — join not yet wired">
        Codes, directory entries, and verification states are static
        illustrative copy. No lookup runs and no access request is sent.
      </Alert>
    </OnboardingShell>
  );
}
