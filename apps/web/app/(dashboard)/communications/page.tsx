import { Alert } from "@teambaze/ui";
import { CommunicationsWorkspace } from "../../../components/operations/CommunicationsWorkspace";
import { getWorkspace } from "../../../lib/club-workspace";

export const dynamic = "force-dynamic";

export default async function CommunicationsPage({ searchParams }: { searchParams: { view?: string } }) {
  const workspace = await getWorkspace();
  if (!workspace?.club) return <div className="tb-page"><Alert tone="warning" title="No active club" /></div>;
  if (!workspace.permissions.includes("club.view")) return <div className="tb-page"><Alert tone="warning" title="Communications access unavailable" /> </div>;
  const view = searchParams.view === "sent" || searchParams.view === "compose" ? searchParams.view : "conversations";
  return <CommunicationsWorkspace clubId={workspace.club.id} canSend={workspace.permissions.includes("club.manage")} view={view} />;
}
