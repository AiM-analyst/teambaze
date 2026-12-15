import { OnboardingShell } from "../../../components/onboarding/OnboardingShell";
import { OrgTypeForm } from "../../../components/onboarding/OnboardingFlow";
import { getOnboardingState, getDb } from "@teambaze/database";
import { requireOnboardingUser } from "../../../lib/onboarding-page";

export const dynamic = "force-dynamic";
export default async function OrgTypePage() {
 const session = await requireOnboardingUser();
 const state = await getOnboardingState(getDb(), session.user.id);
 return (
 <OnboardingShell userLabel={session.user.displayName ?? session.user.email} step="type">
 <div className="tb-join"><h1>What are you setting up?</h1><p>Choose the type of organisation you manage.</p></div>
 <OrgTypeForm initial={state.draft?.organisationType ?? "club"} />
 </OnboardingShell>
 );
}
