import { Badge } from "@teambaze/ui";
import { OnboardingShell } from "../../../../components/onboarding/OnboardingShell";
import { StaffForm } from "../../../../components/onboarding/OnboardingFlow";
import { onboardingContext } from "../../../../lib/onboarding-page";

export const dynamic = "force-dynamic";
export default async function StaffPage({ searchParams }: { searchParams: { clubId?: string } }) {
 const ctx = await onboardingContext(searchParams.clubId);
 return (
 <OnboardingShell userLabel={ctx.userLabel} step="staff">
 <div className="tb-join"><p className="tb-onb__stepmeta"><Badge tone="periwinkle">Staff &amp; access</Badge><span>Invitations</span></p><h1>Invite staff</h1><p>Invitations are hashed, expiring and never grant permissions by themselves.</p></div>
 {ctx.club ? <StaffForm clubId={ctx.club.id} initialInvitations={ctx.invitations} /> : <p>Create a club first.</p>}
 </OnboardingShell>
 );
}
