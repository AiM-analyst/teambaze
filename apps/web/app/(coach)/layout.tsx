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

  const isManager = workspace.roles.includes("team_manager");
  const navigation = isManager ? COACH_NAV.map(group => ({ ...group, heading: "Team operations", links: group.links.map(link => link.id === "coach-overview" ? { ...link, href: "/coach/manager", label: "Manager overview" } : link.id === "coach-squads" ? { ...link, label: "Teams & rosters" } : link.id === "coach-fixtures" ? { ...link, label: "Fixtures & logistics" } : link) })) : COACH_NAV;
  const groups = filterNavByPermissions(navigation, workspace.permissions);

  return (
    <ShellHost
      groups={groups}
      fallbackTitle={isManager ? "Team Manager" : "Coach Workspace"}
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