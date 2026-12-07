import { Badge } from "@teambaze/ui";
import { OnboardingShell } from "../../../../components/onboarding/OnboardingShell";
import { BrandingForm } from "../../../../components/onboarding/OnboardingFlow";
import { onboardingContext } from "../../../../lib/onboarding-page";

export const dynamic = "force-dynamic";
export default async function BrandingPage({ searchParams }: { searchParams: { clubId?: string } }) {
 const ctx = await onboardingContext(searchParams.clubId);
 if (!ctx.club) return <OnboardingShell><p>Create a club first.</p></OnboardingShell>;
 return (
 <OnboardingShell userLabel={ctx.userLabel} step="identity">
 <div className="tb-join"><p className="tb-onb__stepmeta"><Badge tone="periwinkle">Step 3 of 4</Badge><span>Club branding</span></p><h1>Upload your club crest</h1><p>Logo, banner and colours are stored as club-owned media and shown across the workspace.</p></div>
 <BrandingForm clubId={ctx.club.id} initialLogo={ctx.club.logoUrl} assets={ctx.assets} />
 </OnboardingShell>
 );
}
