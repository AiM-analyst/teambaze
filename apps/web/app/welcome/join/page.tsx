import { ArrowLeft } from "lucide-react";
import { OnboardingShell } from "../../../components/onboarding/OnboardingShell";
import { JoinClubForm } from "../../../components/onboarding/OnboardingFlow";
import { requireOnboardingUser } from "../../../lib/onboarding-page";

export const dynamic = "force-dynamic";

export default async function JoinPage({ searchParams }: { searchParams: { invite?: string } }) {
  const nextPath = searchParams.invite
    ? `/welcome/join?invite=${encodeURIComponent(searchParams.invite)}` : "/welcome/join";
  const session = await requireOnboardingUser(nextPath);

  return (
    <OnboardingShell userLabel={session.user.displayName ?? session.user.email}>
      <div className="tb-setup__join">
        <a className="tb-setup__back" href="/welcome"><ArrowLeft size={16} aria-hidden="true" /> Back to welcome</a>
        <div className="tb-join">
          <h1>Join an existing club</h1>
          <p>Use your invitation link or enter the registration code from your club administrator.</p>
        </div>
        <JoinClubForm inviteToken={searchParams.invite} />
      </div>
    </OnboardingShell>
  );
}
