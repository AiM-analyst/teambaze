import { redirect } from "next/navigation";
import { ShellHost } from "../../components/shell/ShellHost";
import { COACH_NAV, filterNavByPermissions } from "../../components/shell/nav-config";
import { getWorkspace, initials, roleLabel } from "../../lib/club-workspace";
import { getCoachWorkspace } from "../../lib/coach-workspace";

/**
 * Coach Workspace shell.
 *
 * Same shell and same server-side workspace resolution as Club Admin, with a
 * different navigation group. Access is gated on the SERVER: a user with no
 * coaching role in the active club is redirected to their Club Admin
 * workspace rather than shown an empty coach screen.
 */
export default async function CoachLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const workspace = await getWorkspace();
  // A stale tb_session cookie would loop back here; clear it first.
  if (!workspace) redirect("/api/auth/session/reset?next=/coach");
  if (!workspace.club) redirect("/welcome?reason=no_active_club");

  const coach = await getCoachWorkspace();
  if (!coach) redirect("/overview");

  const groups = filterNavByPermissions(COACH_NAV, workspace.permissions);

  return (
    <ShellHost
      groups={groups}
      fallbackTitle="Coach Workspace"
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