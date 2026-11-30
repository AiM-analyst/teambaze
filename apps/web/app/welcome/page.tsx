import { Alert, Badge, Button, Card } from "@teambaze/ui";
import { DemoForm } from "../../components/onboarding/DemoForm";
import { OnboardingShell } from "../../components/onboarding/OnboardingShell";
import { JoinModal } from "./JoinModal";

/* Onboarding gateway — visual build only. Nothing here creates or joins a
 * club: buttons route to the next demo screen, the invite card is
 * illustrative copy. See docs/IMPLEMENTATION-ROADMAP.md (Phase 3). */
export default function WelcomePage() {
  return (
    <OnboardingShell>
      <p className="tb-onb__verify">
        <span className="tb-pulse" aria-hidden="true" />
        Signed in as <strong>ahmed.director@apexacademy.org</strong>
        <span aria-hidden="true">•</span>
        <a href="/sign-in">Switch account</a>
      </p>
      <div className="tb-onb__hero">
        <p className="tb-onb__kicker">Gateway • Choose Your Path</p>
        <h1>
          Welcome to{" "}
          <span className="tb-underline">
            TeamBaze
          </span>
        </h1>
        <p>
          Everything behind the game starts here. Let&apos;s calibrate your
          operational hub and connect your athletic organisation.
        </p>
      </div>
      <Alert tone="info" title="Demo only — onboarding not yet wired">
        These pathways are illustrative. Nothing is created, joined, or
        approved; the invite is demo copy, not a real invitation.
      </Alert>
      <div className="tb-onb__grid3">
        <Card className="tb-gate tb-gate--lead">
          <span className="tb-gate__glow tb-gate__glow--tl" aria-hidden="true" />
          <div className="tb-gate__top">
            <Badge tone="mint">Executive &amp; Admin</Badge>
            <span className="tb-gate__icon" aria-hidden="true">
              01
            </span>
          </div>
          <div>
            <h2>Create an Organisation</h2>
            <p>
              Set up a new league, association, multi-sport club, or academy
              from scratch. You will configure governing structures, squads,
              financial portals, and staff roles.
            </p>
          </div>
          <ul className="tb-gate__feats">
            <li>
              <span aria-hidden="true">✓</span> Multi-Sport Governance Matrix
            </li>
            <li>
              <span aria-hidden="true">✓</span> Custom Domain &amp; White-label
              Portal
            </li>
            <li>
              <span aria-hidden="true">✓</span> Executive Admin Privileges
            </li>
          </ul>
          <div className="tb-gate__foot">
            <a className="tb-btn tb-btn--primary" href="/welcome/org-type">
              <span className="tb-btn__label">Start Organisation Setup</span>
              <span className="tb-btn__arrow" aria-hidden="true">
                →
              </span>
            </a>
            <p className="tb-gate__note">
              Recommended for Directors &amp; General Managers
            </p>
          </div>
        </Card>
        <Card className="tb-gate">
          <div className="tb-gate__top">
            <Badge tone="slate">Coaches &amp; Operations</Badge>
            <span className="tb-gate__icon tb-gate__icon--alt" aria-hidden="true">
              02
            </span>
          </div>
          <div>
            <h2>Join an Organisation</h2>
            <p>
              Connect to an active club using an access token or unique
              organisation identifier provided by your club director,
              department head, or head coach.
            </p>
          </div>
          <ul className="tb-gate__feats">
            <li>
              <span aria-hidden="true">✓</span> Fast Token Verification
            </li>
            <li>
              <span aria-hidden="true">✓</span> Multi-Team Roster Assignments
            </li>
            <li>
              <span aria-hidden="true">✓</span> Role-Based Governance Approval
            </li>
          </ul>
          <div className="tb-gate__foot">
            <JoinModal
              triggerLabel="Enter Code or Find Org"
              triggerHint="Opens an illustrative code-entry dialog — nothing is verified."
            />
            <p className="tb-gate__note">
              Requires valid Club ID or Join Code · or{" "}
              <a href="/welcome/join">open the join page →</a>
            </p>
          </div>
        </Card>
        <Card className="tb-gate">
          <span className="tb-gate__glow tb-gate__glow--br" aria-hidden="true" />
          <div className="tb-gate__top">
            <Badge tone="periwinkle">Athletes &amp; Families</Badge>
            <span
              className="tb-gate__icon tb-gate__icon--invite"
              aria-hidden="true"
            >
              03
              <span className="tb-gate__count">1</span>
            </span>
          </div>
          <div>
            <h2>Accept an Invitation</h2>
            <p>
              Continue from an email or direct invitation link dispatched by
              your squad manager, coach, official, or athletic board for direct
              roster synchronization.
            </p>
          </div>
          <ul className="tb-gate__feats">
            <li>
              <span aria-hidden="true">✓</span> Pre-Verified Athlete Roster
              Profile
            </li>
            <li>
              <span aria-hidden="true">✓</span> Instant Calendar &amp; Match
              Schedule Sync
            </li>
            <li>
              <span aria-hidden="true">✓</span> Guardian &amp; Medical
              Clearance Support
            </li>
          </ul>
          <div className="tb-gate__foot">
            <DemoForm
              label="Accept invitation (demo)"
              className="tb-gate__foot"
            >
              <Button variant="secondary" fullWidth type="submit">
                Check Pending Invites <span className="tb-gate__found">1 Found</span>
              </Button>
            </DemoForm>
            <p className="tb-gate__note">
              Linked to ahmed.director@apexacademy.org (demo copy)
            </p>
          </div>
        </Card>
      </div>
      <Card className="tb-onb__invite">
        <div className="tb-onb__invite-main">
          <span className="tb-onb__invite-icon" aria-hidden="true">
            AA
          </span>
          <div>
            <p className="tb-onb__invite-sent">
              Incoming Direct Roster Invite • Sent 2 hours ago (demo copy)
            </p>
            <h3>Apex Academy U-18 Premier Division • Head Coach Invitation</h3>
            <p className="tb-onb__invite-sub">
              Dispatched by League Secretary Marcus Vance (London District
              Athletic Union)
            </p>
          </div>
        </div>
        <DemoForm
          label="Respond to demo invitation"
          className="tb-onb__invite-actions"
        >
          <Button variant="ghost" type="submit">
            Decline
          </Button>
          <Button variant="primary" type="submit">
            Claim Role &amp; Sync
          </Button>
        </DemoForm>
      </Card>
      <Card className="tb-onb__reassure">
        <div>
          <h2>Not sure which pathway to pick?</h2>
          <p>
            If your club manager or head coach has already provisioned your
            slot, choose <strong>Accept an Invitation</strong> above. In
            TeamBaze, a single account can operate as an Executive in one club
            while coaching in another without duplicate credentials.
          </p>
        </div>
        <a href="/entry-points">Read Operations Guide →</a>
      </Card>
    </OnboardingShell>
  );
}
