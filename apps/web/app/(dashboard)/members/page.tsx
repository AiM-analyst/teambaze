import { Alert } from "@teambaze/ui";
import { MembershipWorkspace } from "../../../components/members/MembershipWorkspace";
import { getWorkspace } from "../../../lib/club-workspace";

/**
 * Members Management — the Figma Members frame backed by the existing
 * protected member APIs. The server passes only the authorised clubId and
 * resolved permissions; the client never chooses a tenant.
 */
export const dynamic = "force-dynamic";

export default async function MembersPage({ searchParams }: { searchParams: { view?: string } }) {
  const workspace = await getWorkspace();

  if (!workspace?.club) {
    return (
      <div className="tb-page">
        <Alert tone="warning" title="No active club">
          You need an active club membership to view membership.
        </Alert>
      </div>
    );
  }
  if (!workspace.permissions.includes("members.view")) {
    return (
      <div className="tb-page">
        <Alert tone="warning" title="Members are not available to your role">
          Ask a club administrator if you need access to the membership workspace.
        </Alert>
      </div>
    );
  }

  return <MembershipWorkspace clubId={workspace.club.id} permissions={workspace.permissions} initialView={searchParams.view} />;
}
