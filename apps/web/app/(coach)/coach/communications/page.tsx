import { Alert } from "@teambaze/ui";
import { ClubNotices } from "../../../../components/operations/ClubNotices";
import { getCoachWorkspace } from "../../../../lib/coach-workspace";

export const dynamic = "force-dynamic";

export default async function CoachCommunicationsPage() {
  const coach = await getCoachWorkspace();
  const club = coach?.workspace.club;
  if (!coach || !club) return <div className="tb-page"><Alert tone="warning" title="No active club" /></div>;
  return <ClubNotices clubId={club.id} clubName={club.name} userId={coach.workspace.user.id} />;
}
