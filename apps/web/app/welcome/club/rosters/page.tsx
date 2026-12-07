import { Badge } from "@teambaze/ui";
import { OnboardingShell } from "../../../../components/onboarding/OnboardingShell";
import { TeamForm } from "../../../../components/onboarding/OnboardingFlow";
import { onboardingContext } from "../../../../lib/onboarding-page";

export const dynamic = "force-dynamic";
export default async function RostersPage({ searchParams }: { searchParams: { clubId?: string } }) {
 const ctx = await onboardingContext(searchParams.clubId);
 return (
 <OnboardingShell userLabel={ctx.userLabel} step="rosters">
 <div className="tb-join"><p className="tb-onb__stepmeta"><Badge tone="periwinkle">Step 4 of 4</Badge><span>Cricket teams &amp; squads</span></p><h1>Set up your cricket teams</h1><p>Teams are saved to this club and available in the Club Admin Teams module.</p></div>
 {ctx.club ? <TeamForm clubId={ctx.club.id} initialTeams={ctx.teams} /> : <p>Create a club first.</p>}
 </OnboardingShell>
 );
}
