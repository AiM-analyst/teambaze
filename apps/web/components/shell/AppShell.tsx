"use client";

import * as React from "react";
import { Drawer } from "@teambaze/ui";
import { NAV_BY_ROLE, type ShellRole } from "./nav-config";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";

export interface AppShellProps {
  role?: ShellRole;
  title: string;
  activeId?: string;
  children: React.ReactNode;
}

export function AppShell({ role = "club-admin", title, activeId, children }: AppShellProps) {
  const [navOpen, setNavOpen] = React.useState(false);
  const groups = NAV_BY_ROLE[role];

  return (
    <div className="tb-shell">
      <div className="tb-shell__sidebar">
        <Sidebar groups={groups} activeId={activeId} />
      </div>
      <div className="tb-shell__main">
        <Topbar title={title} showMenuButton onMenuClick={() => setNavOpen(true)} />
        <main className="tb-shell__content">{children}</main>
      </div>
      <Drawer open={navOpen} onClose={() => setNavOpen(false)} title="TeamBaze navigation" side="left">
        <div onClick={() => setNavOpen(false)}>
          <Sidebar groups={groups} activeId={activeId} />
        </div>
      </Drawer>
    </div>
  );
}
