import { Badge } from "@teambaze/ui";
import { OnboardingShell } from "../../../../components/onboarding/OnboardingShell";
import { ReviewLaunch } from "../../../../components/onboarding/OnboardingFlow";
import { getDb, getOnboardingReview } from "@teambaze/database";
import { onboardingContext } from "../../../../lib/onboarding-page";

export const dynamic = "force-dynamic";
export default async function ReviewPage({ searchParams }: { searchParams: { clubId?: string } }) {
 const ctx = await onboardingContext(searchParams.clubId);
 if (!ctx.club) return <OnboardingShell><p>Create a club first.</p></OnboardingShell>;
 const review = await getOnboardingReview(getDb(), ctx.club.id);
 return (
 <OnboardingShell userLabel={ctx.userLabel} step="review">
 <div className="tb-join"><p className="tb-onb__stepmeta"><Badge tone="periwinkle">Review &amp; launch</Badge><span>Saved records</span></p><h1>Review your setup</h1><p>Everything below is read from PostgreSQL. Launch opens the real Club Admin dashboard.</p></div>
 <ReviewLaunch clubId={ctx.club.id} review={JSON.parse(JSON.stringify(review ?? {}))} />
 </OnboardingShell>
 );
}
