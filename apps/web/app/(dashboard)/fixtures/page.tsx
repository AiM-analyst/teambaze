import { Alert } from "@teambaze/ui";
import { FixturesWorkspace } from "../../../components/fixtures/FixturesWorkspace";
import { getWorkspace } from "../../../lib/club-workspace";

/**
 * Fixtures & Results — real scheduling and result entry, scoped to the
 * authorised club. The server passes the clubId and resolved permissions;
 * the client never chooses a tenant.
 */
export const dynamic = "force-dynamic";

export default async function FixturesPage({ searchParams }: { searchParams: { action?: string; match?: string } }) {
  const workspace = await getWorkspace();

  if (!workspace?.club) {
    return (
      <div className="tb-page">
        <Alert tone="warning" title="No active club">
          You need an active club membership to view fixtures.
        </Alert>
      </div>
    );
  }
  if (!workspace.permissions.includes("fixtures.view")) {
    return (
      <div className="tb-page">
        <Alert tone="warning" title="Fixtures are not available to your role">
          Ask a club administrator if you need access to fixtures.
        </Alert>
      </div>
    );
  }

  return <FixturesWorkspace clubId={workspace.club.id} permissions={workspace.permissions}
    initialMatchId={searchParams.match} startCreating={searchParams.action === "create"} />;
}
