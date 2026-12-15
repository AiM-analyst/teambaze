import { ArrowRight, Building2, LayoutDashboard, UserRoundPlus } from "lucide-react";
import { redirect } from "next/navigation";
import { OnboardingShell } from "../../components/onboarding/OnboardingShell";
import { requireOnboardingUser } from "../../lib/onboarding-page";
import { getOnboardingState, getDb } from "@teambaze/database";

export const dynamic = "force-dynamic";

export default async function WelcomePage({ searchParams }: { searchParams: { invite?: string } }) {
  if (searchParams.invite) redirect(`/welcome/join?invite=${encodeURIComponent(searchParams.invite)}`);
  const session = await requireOnboardingUser();
  const state = await getOnboardingState(getDb(), session.user.id);
  const draftClub = state.draftClubs[0];
  const resuming = Boolean(draftClub || state.draft);
  const resumeStep = draftClub?.onboardingDraft?.branding ? "/rosters" : "/branding";
  const setupHref = draftClub
    ? `/welcome/club${resumeStep}?clubId=${encodeURIComponent(draftClub.id)}`
    : state.draft ? "/welcome/club" : "/welcome/org-type";
  const firstName = session.user.displayName?.trim().split(/\s+/)[0];

  return (
    <OnboardingShell userLabel={session.user.displayName ?? session.user.email}>
      <section className="tb-setup__hero" aria-labelledby="welcome-title">
        <div>
          {firstName && <p>Welcome, {firstName}</p>}
          <h1 id="welcome-title">Get started with TeamBaze</h1>
          <p>Set up your club workspace or join a club that already uses TeamBaze.</p>
        </div>
      </section>
      {state.activeClubs.some(({ club }) => club.clubStatus === "active") && (
        <a className="tb-setup__workspace" href="/overview">
          <LayoutDashboard size={20} aria-hidden="true" /> Open my workspace <ArrowRight size={18} aria-hidden="true" />
        </a>
      )}
      <div className="tb-setup__choices">
        <section>
          <span className="tb-setup__icon"><Building2 size={23} aria-hidden="true" /></span>
          <h2>{resuming ? "Finish setting up your club" : "Create a club"}</h2>
          <p>{draftClub ? `Continue setup for ${draftClub.name}.` : "Set up your club details, add teams and invite staff."}</p>
          <a className="tb-setup__action" href={setupHref}>
            {resuming ? "Resume club setup" : "Start club setup"} <ArrowRight size={17} aria-hidden="true" />
          </a>
        </section>
        <section>
          <span className="tb-setup__icon"><UserRoundPlus size={23} aria-hidden="true" /></span>
          <h2>Join a club</h2>
          <p>Use the invitation link or registration code provided by your club.</p>
          <a className="tb-setup__action tb-setup__action--secondary" href="/welcome/join">
            Join an existing club <ArrowRight size={17} aria-hidden="true" />
          </a>
        </section>
      </div>
    </OnboardingShell>
  );
}
