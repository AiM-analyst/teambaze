import { Alert } from "@teambaze/ui";
import { GuardiansPanel } from "../../../components/members/GuardiansPanel";
import { MembersWorkspace } from "../../../components/members/MembersWorkspace";
import { getWorkspace } from "../../../lib/club-workspace";

/**
 * Members Management — the Figma Members frame backed by the existing
 * protected member APIs. The server passes only the authorised clubId and
 * resolved permissions; the client never chooses a tenant.
 */
export const dynamic = "force-dynamic";

export default async function MembersPage() {
  const workspace = await getWorkspace();

  if (!workspace?.club) {
    return (
      <div className="tb-page">
        <Alert tone="warning" title="No active club">
          You need an active club membership to view members.
        </Alert>
      </div>
    );
  }
  if (!workspace.permissions.includes("members.view")) {
    return (
      <div className="tb-page">
        <Alert tone="warning" title="Members are not available to your role">
          Ask a club administrator if you need access to the member directory.
        </Alert>
      </div>
    );
  }

  return (
    <>
      <MembersWorkspace
        clubId={workspace.club.id}
        permissions={workspace.permissions}
      />
      <div className="tb-page">
        <GuardiansPanel clubId={workspace.club.id} permissions={workspace.permissions} />
      </div>
    </>
  );
}
