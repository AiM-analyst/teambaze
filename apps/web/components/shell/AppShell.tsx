"use client";

import * as React from "react";
import { Drawer } from "@teambaze/ui";
import type { NavGroup } from "./nav-config";
import { Sidebar } from "./Sidebar";
import { Topbar, type TopbarClub } from "./Topbar";

/**
 * Same Figma shell frame as before (sidebar + topbar + content + mobile
 * drawer). All display values arrive from the server-resolved workspace;
 * the navigation array is already filtered by the user's permissions.
 */
export interface AppShellProps {
  groups: Array<NavGroup>;
  title: string;
  activeId?: string;
  club: { id: string; name: string; logoUrl: string | null; primaryColour?: string | null; secondaryColour?: string | null };
  clubAdmin?: boolean;
  clubs: TopbarClub[];
  user: { name: string; email: string; initials: string };
  roleLabel: string;
  children: React.ReactNode;
}

export function AppShell({
  groups,
  clubAdmin,
  title,
  activeId,
  club,
  clubs,
  user,
  roleLabel,
  children,
}: AppShellProps) {
  const [navOpen, setNavOpen] = React.useState(false);

  const sidebar = (
    <Sidebar
      groups={groups}
      clubName={club.name}
      clubLogo={club.logoUrl}
      clubColour={club.primaryColour}
      clubSecondaryColour={club.secondaryColour}
      clubMeta={clubs.length > 1 ? `${clubs.length} clubs • Active` : "Active club"}
      userName={user.name}
      userRole={roleLabel}
      userInitials={user.initials}
      activeId={activeId}
    />
  );

  return (
    <div className={clubAdmin ? "tb-shell tb-shell--club-admin" : "tb-shell"}>
      <div className="tb-shell__sidebar">{sidebar}</div>
      <div className="tb-shell__main">
        <Topbar
          title={title}
          clubAdmin={clubAdmin}
          canOpenSettings={groups.some((group) => group.links.some((link) => link.id === "settings"))}
          userName={user.name}
          clubName={club.name}
          activeClubId={club.id}
          clubs={clubs}
          showMenuButton
          onMenuClick={() => setNavOpen(true)}
        />
        <main className="tb-shell__content">{children}</main>
      </div>
      <Drawer open={navOpen} onClose={() => setNavOpen(false)} title="TeamBaze navigation" side="left">
        <div onClick={(event) => { if ((event.target as HTMLElement).closest("a")) setNavOpen(false); }}>{sidebar}</div>
      </Drawer>
    </div>
  );
}
