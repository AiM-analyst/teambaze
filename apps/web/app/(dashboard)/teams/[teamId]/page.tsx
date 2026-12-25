import { Alert } from "@teambaze/ui";
import { TeamDashboardWorkspace } from "../../../../components/teams/TeamDashboardWorkspace";
import { getWorkspace } from "../../../../lib/club-workspace";

export const dynamic = "force-dynamic";

export default async function TeamDetailPage({ params, searchParams }: { params: { teamId: string }; searchParams: { tab?: string } }) {
  const workspace = await getWorkspace();
  if (!workspace?.club) return <div className="tb-page"><Alert tone="warning" title="No active club">You need an active club membership to view this team.</Alert></div>;
  if (!workspace.permissions.includes("teams.view")) return <div className="tb-page"><Alert tone="warning" title="Team access unavailable">Ask a club administrator if you need access to teams.</Alert></div>;
  return <TeamDashboardWorkspace clubId={workspace.club.id} teamId={params.teamId} permissions={workspace.permissions} initialTab={searchParams.tab} />;
}
