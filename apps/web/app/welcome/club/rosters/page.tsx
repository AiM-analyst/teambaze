import { redirect } from "next/navigation";
import { OnboardingShell } from "../../../../components/onboarding/OnboardingShell";
import { TeamForm } from "../../../../components/onboarding/OnboardingFlow";
import { onboardingContext } from "../../../../lib/onboarding-page";

export const dynamic = "force-dynamic";
export default async function RostersPage({ searchParams }: { searchParams: { clubId?: string } }) {
 const ctx = await onboardingContext(searchParams.clubId);
 if (!ctx.club) redirect("/welcome/club");
 return (
 <OnboardingShell userLabel={ctx.userLabel} step="rosters" clubId={ctx.club?.id}>
 <div className="tb-join"><h1>Set up your cricket teams</h1><p>Add the squads you manage. You can add more teams from Club Admin.</p></div>
 <TeamForm clubId={ctx.club.id} initialTeams={ctx.teams} />
 </OnboardingShell>
 );
}
