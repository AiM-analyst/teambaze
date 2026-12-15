import { redirect } from "next/navigation";
import { OnboardingShell } from "../../../../components/onboarding/OnboardingShell";
import { BrandingForm } from "../../../../components/onboarding/OnboardingFlow";
import { onboardingContext } from "../../../../lib/onboarding-page";

export const dynamic = "force-dynamic";
export default async function BrandingPage({ searchParams }: { searchParams: { clubId?: string } }) {
 const ctx = await onboardingContext(searchParams.clubId);
 if (!ctx.club) redirect("/welcome/club");
 return (
 <OnboardingShell userLabel={ctx.userLabel} step="branding" clubId={ctx.club?.id}>
 <div className="tb-join"><h1>Add your club crest</h1><p>Give your club a recognisable identity. You can update branding later in Website.</p></div>
 <BrandingForm clubId={ctx.club.id} initialLogo={ctx.club.logoUrl} initialPrimary={ctx.club.primaryColour} initialSecondary={ctx.club.secondaryColour} assets={ctx.assets} />
 </OnboardingShell>
 );
}
