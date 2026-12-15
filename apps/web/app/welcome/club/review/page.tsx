import { redirect } from "next/navigation";
import { OnboardingShell } from "../../../../components/onboarding/OnboardingShell";
import { ReviewLaunch } from "../../../../components/onboarding/OnboardingFlow";
import { getDb, getOnboardingReview } from "@teambaze/database";
import { onboardingContext } from "../../../../lib/onboarding-page";

export const dynamic = "force-dynamic";
export default async function ReviewPage({ searchParams }: { searchParams: { clubId?: string } }) {
 const ctx = await onboardingContext(searchParams.clubId);
 if (!ctx.club) redirect("/welcome/club");
 const review = await getOnboardingReview(getDb(), ctx.club.id);
 return (
 <OnboardingShell userLabel={ctx.userLabel} step="review" clubId={ctx.club?.id}>
 <div className="tb-join"><h1>Review your club setup</h1><p>Check your club details before opening the admin workspace.</p></div>
 <ReviewLaunch clubId={ctx.club.id} review={JSON.parse(JSON.stringify(review ?? {}))} />
 </OnboardingShell>
 );
}
