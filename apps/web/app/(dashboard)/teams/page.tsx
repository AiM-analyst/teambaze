import { Alert } from "@teambaze/ui";
import { TeamsWorkspace } from "../../../components/teams/TeamsWorkspace";
import { getWorkspace } from "../../../lib/club-workspace";

/**
 * Teams & Squads — the Figma frame backed by the real team APIs.
 *
 * The server passes only the authorised clubId and the resolved permission
 * list; the client never chooses a tenant and never decides authorisation.
 */
export const dynamic = "force-dynamic";

export default async function TeamsPage({ searchParams }: { searchParams: { view?: string } }) {
  const workspace = await getWorkspace();

  if (!workspace?.club) {
    return (
      <div className="tb-page">
        <Alert tone="warning" title="No active club">
          You need an active club membership to view teams.
        </Alert>
      </div>
    );
  }
  if (!workspace.permissions.includes("teams.view")) {
    return (
      <div className="tb-page">
        <Alert tone="warning" title="Teams are not available to your role">
          Ask a club administrator if you need access to teams.
        </Alert>
      </div>
    );
  }

  return <TeamsWorkspace clubId={workspace.club.id} permissions={workspace.permissions} clubLogoUrl={workspace.club.logoUrl} initialView={searchParams.view} />;
}
