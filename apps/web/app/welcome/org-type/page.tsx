import { Badge } from "@teambaze/ui";
import { OnboardingShell } from "../../../components/onboarding/OnboardingShell";
import { OrgTypeForm } from "../../../components/onboarding/OnboardingFlow";
import { getOnboardingState, getDb } from "@teambaze/database";
import { requireOnboardingUser } from "../../../lib/onboarding-page";

export const dynamic = "force-dynamic";
export default async function OrgTypePage() {
 const session = await requireOnboardingUser();
 const state = await getOnboardingState(getDb(), session.user.id);
 return (
 <OnboardingShell userLabel={session.user.displayName ?? session.user.email} step="identity">
 <div className="tb-join"><p className="tb-onb__stepmeta"><Badge tone="periwinkle">Step 1 of 4</Badge><span>Organisation type</span></p><h1>What are you setting up?</h1><p>Choose the club shape that matches your organisation. Your choice is saved immediately.</p></div>
 <OrgTypeForm initial={state.draft?.organisationType ?? "club"} />
 </OnboardingShell>
 );
}
