import { Badge, Card } from "@teambaze/ui";
import { OnboardingShell } from "../../../components/onboarding/OnboardingShell";
import { JoinClubForm } from "../../../components/onboarding/OnboardingFlow";
import { requireOnboardingUser } from "../../../lib/onboarding-page";

export const dynamic = "force-dynamic";
export default async function JoinPage({ searchParams }: { searchParams: { invite?: string } }) {
 // Preserve the invite token across the sign-in round trip.
 const nextPath = searchParams.invite
 ? `/welcome/join?invite=${encodeURIComponent(searchParams.invite)}`
 : "/welcome/join";
 const session = await requireOnboardingUser(nextPath);
 return (
 <OnboardingShell userLabel={session.user.displayName ?? session.user.email}>
 <div className="tb-join"><p className="tb-onb__stepmeta"><Badge tone="slate">Join path</Badge><span>Existing club</span></p><h1>Join an existing club</h1><p>Accept a real invitation or use an active registration code. New memberships remain pending until approved.</p></div>
 <Card><JoinClubForm inviteToken={searchParams.invite} /></Card>
 </OnboardingShell>
 );
}
