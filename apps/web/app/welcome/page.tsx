import { Alert, Badge, Button, Card } from "@teambaze/ui";
import { OnboardingShell } from "../../components/onboarding/OnboardingShell";
import { JoinClubForm } from "../../components/onboarding/OnboardingFlow";
import { requireOnboardingUser } from "../../lib/onboarding-page";
import { getOnboardingState, getDb } from "@teambaze/database";

export const dynamic = "force-dynamic";

export default async function WelcomePage({ searchParams }: { searchParams: { invite?: string } }) {
 const session = await requireOnboardingUser();
 const state = await getOnboardingState(getDb(), session.user.id);
 const draft = state.draftClubs[0];
 return (
 <OnboardingShell userLabel={session.user.displayName ?? session.user.email}>
 <div className="tb-join">
 <p className="tb-onb__stepmeta"><Badge tone="periwinkle">Welcome</Badge><span>Choose your path</span></p>
 <h1>Welcome to TeamBaze, {session.user.displayName ?? session.user.email.split("@")[0]}</h1>
 <p>Create a cricket club, resume saved setup, or join with a genuine invitation or registration code.</p>
 </div>
 {state.draft || draft ? (
 <Alert tone="info" title="Saved setup found">You have club setup in progress. Continue where you left off.</Alert>
 ) : null}
 <Card>
 <div className="tb-cardhead"><h2>Create a club</h2><Badge tone="mint">Real club setup</Badge></div>
 <p>Set up club identity, branding, cricket teams and staff access. Each step saves to PostgreSQL.</p>
 <Button onClick={undefined as never} variant="primary"><a href="/welcome/org-type" style={{ color: "inherit", textDecoration: "none" }}>{draft ? "Continue setup" : "Create my club"}</a></Button>
 </Card>
 <Card><div className="tb-cardhead"><h2>Join an existing club</h2></div><JoinClubForm inviteToken={searchParams.invite} /></Card>
 {state.pendingInvitations.length > 0 && <Card><div className="tb-cardhead"><h2>Pending invitations</h2></div><p>{state.pendingInvitations.length} invitation(s) linked to your email.</p></Card>}
 </OnboardingShell>
 );
}
