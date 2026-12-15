import { Alert } from "@teambaze/ui";
import { ClubNotices } from "../../../../components/operations/ClubNotices";
import { getPlayerPortal } from "../../../../lib/player-portal";

export const dynamic = "force-dynamic";

export default async function PlayerAnnouncementsPage() {
  const portal = await getPlayerPortal();
  const club = portal?.workspace.club;
  if (!portal || !club) return <div className="tb-page"><Alert tone="warning" title="No active club" /></div>;
  return <ClubNotices clubId={club.id} clubName={club.name} userId={portal.workspace.user.id} />;
}
