import { redirect } from "next/navigation";
import { OnboardingShell } from "../../../../components/onboarding/OnboardingShell";
import { StaffForm } from "../../../../components/onboarding/OnboardingFlow";
import { onboardingContext } from "../../../../lib/onboarding-page";

export const dynamic = "force-dynamic";
export default async function StaffPage({ searchParams }: { searchParams: { clubId?: string } }) {
 const ctx = await onboardingContext(searchParams.clubId);
 if (!ctx.club) redirect("/welcome/club");
 return (
 <OnboardingShell userLabel={ctx.userLabel} step="staff" clubId={ctx.club?.id}>
 <div className="tb-join"><h1>Invite your staff</h1><p>Invite coaches and other staff now, or continue and do this later.</p></div>
 <StaffForm clubId={ctx.club.id} initialInvitations={ctx.invitations} />
 </OnboardingShell>
 );
}
