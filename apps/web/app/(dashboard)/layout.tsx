import { redirect } from "next/navigation";
import { ShellHost } from "../../components/shell/ShellHost";
import {
  CLUB_ADMIN_NAV,
  filterNavByPermissions,
} from "../../components/shell/nav-config";
import {
  getWorkspace,
  initials,
  roleLabel,
} from "../../lib/club-workspace";
import { isFanOnlyMembership } from "../../lib/fan-access";

/**
 * Authenticated club-admin shell.
 *
 * The workspace is resolved on the SERVER on every request: session → active
 * memberships → chosen club → membership → roles + deny-wins permissions.
 * No client component is trusted with an authorisation decision.
 */
export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const workspace = await getWorkspace();
  // A stale tb_session cookie makes middleware bounce /sign-in straight back
  // to /overview. Route through the handler that clears it first.
  if (!workspace) redirect("/api/auth/session/reset?next=/overview");
  if (!workspace.club) redirect("/welcome?reason=no_active_club");
  if (isFanOnlyMembership(workspace.membershipType, workspace.roles)) redirect(`/${workspace.club.slug}`);

  const groups = filterNavByPermissions(CLUB_ADMIN_NAV, workspace.permissions);

  return (
    <ShellHost
      groups={groups}
      clubAdmin
      club={{
        id: workspace.club.id,
        name: workspace.club.name,
        logoUrl: workspace.club.logoUrl,
        primaryColour: workspace.club.primaryColour,
        secondaryColour: workspace.club.secondaryColour,
      }}
      clubs={workspace.clubs.map((c) => ({ id: c.id, name: c.name }))}
      user={{
        name: workspace.user.name,
        email: workspace.user.email,
        initials: initials(workspace.user.name),
        profileImageUrl: workspace.user.profileImageUrl,
      }}
      roleLabel={roleLabel(workspace.roles)}
    >
      {children}
    </ShellHost>
  );
}
