import { Badge } from "@teambaze/ui";
import { OnboardingShell } from "../../../components/onboarding/OnboardingShell";
import { ClubIdentityForm } from "../../../components/onboarding/OnboardingFlow";
import { onboardingContext } from "../../../lib/onboarding-page";

export const dynamic = "force-dynamic";
export default async function ClubIdentityPage({ searchParams }: { searchParams: { clubId?: string } }) {
 const ctx = await onboardingContext(searchParams.clubId);
 const draftData = (ctx.state.draft?.data ?? ctx.club?.onboardingDraft ?? {}) as Record<string, string>;
 return (
 <OnboardingShell userLabel={ctx.userLabel} step="identity">
 <div className="tb-join"><p className="tb-onb__stepmeta"><Badge tone="periwinkle">Step 2 of 4</Badge><span>Club identity</span></p><h1>{ctx.club ? "Review your club identity" : "Tell us about your club"}</h1><p>Saved fields persist. Your club is created with an active owner membership and club_owner role.</p></div>
 <ClubIdentityForm organisationType={ctx.club?.organisationType ?? ctx.state.draft?.organisationType ?? "club"} initial={{
 name: ctx.club?.name ?? draftData.name ?? "", shortName: ctx.club?.shortName ?? draftData.shortName ?? "",
 description: ctx.club?.description ?? draftData.description ?? "", history: ctx.club?.history ?? draftData.history ?? "",
 contactEmail: ctx.club?.contactEmail ?? draftData.contactEmail ?? "", contactPhone: ctx.club?.contactPhone ?? draftData.contactPhone ?? "",
 websiteUrl: ctx.club?.websiteUrl ?? draftData.websiteUrl ?? "", address: ctx.club?.address ?? draftData.address ?? "",
 city: ctx.club?.city ?? draftData.city ?? "", state: ctx.club?.state ?? draftData.state ?? "", country: ctx.club?.country ?? draftData.country ?? "",
 timezone: ctx.club?.timezone ?? "Europe/London", currency: ctx.club?.currency ?? "GBP",
 }} existingClubId={ctx.club?.id} />
 </OnboardingShell>
 );
}
