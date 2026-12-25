import { redirect } from "next/navigation";
import { ShellHost } from "../../components/shell/ShellHost";
import { PLAYER_NAV } from "../../components/shell/nav-config";
import { getWorkspace, initials, roleLabel } from "../../lib/club-workspace";
import { getPlayerPortal } from "../../lib/player-portal";
import { isFanOnlyMembership } from "../../lib/fan-access";

/**
 * Player Portal shell.
 *
 * Same shell and server-side workspace resolution as the Coach Workspace,
 * with player navigation. Access requires a session and an active club; the
 * data itself is per-user (the portal queries filter by the caller's own
 * userId). Fan-only audience records are intentionally sent to the public
 * club site instead of being given a workspace shell.
 */
export default async function PlayerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const workspace = await getWorkspace();
  // A stale tb_session cookie would loop back here; clear it first.
  if (!workspace) redirect("/api/auth/session/reset?next=/player");
  if (!workspace.club) redirect("/welcome?reason=no_active_club");
  if (isFanOnlyMembership(workspace.membershipType, workspace.roles)) redirect(`/${workspace.club.slug}`);

  const portal = await getPlayerPortal();
  if (!portal) redirect("/welcome?reason=no_active_club");

  return (
    <ShellHost
      groups={PLAYER_NAV}
      fallbackTitle="Player Portal"
      club={{
        id: workspace.club.id,
        name: workspace.club.name,
        logoUrl: workspace.club.logoUrl,
      }}
      clubs={workspace.clubs.map((c) => ({ id: c.id, name: c.name }))}
      user={{
        name: workspace.user.name,
        email: workspace.user.email,
        initials: initials(workspace.user.name),
      }}
      roleLabel={roleLabel(workspace.roles)}
    >
      {children}
    </ShellHost>
  );
}
