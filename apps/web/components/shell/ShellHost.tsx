"use client";

import { usePathname } from "next/navigation";
import { AppShell } from "./AppShell";
import type { NavGroup } from "./nav-config";
import type { TopbarClub } from "./Topbar";

const ROUTES: Record<string, { title: string; activeId?: string }> = {
  "/overview": { title: "Overview", activeId: "overview" },
  "/members": { title: "Members", activeId: "members" },
  "/teams": { title: "Teams & Squads", activeId: "teams" },
  "/fixtures": { title: "Fixtures & Results", activeId: "fixtures" },
  "/calendar": { title: "Calendar & Training", activeId: "calendar" },
  "/seasons": { title: "Seasons", activeId: "seasons" },
  "/payments": { title: "Payments & Finance", activeId: "payments" },
  "/reports": { title: "Reports & Analytics", activeId: "reports" },
  "/website": { title: "Website", activeId: "website" },
  "/settings": { title: "Settings", activeId: "settings" },
  "/ask-ai": { title: "Ask TeamBaze AI" },
};

export interface ShellHostProps {
  groups: NavGroup[];
  club: { id: string; name: string; logoUrl: string | null };
  clubs: TopbarClub[];
  user: { name: string; email: string; initials: string };
  roleLabel: string;
  children: React.ReactNode;
}

/** Client-only concern: which route is active. All security data is server-provided. */
export function ShellHost({ groups, club, clubs, user, roleLabel, children }: ShellHostProps) {
  const pathname = usePathname();
  const route = ROUTES[pathname] ?? { title: "Club Admin" };
  return (
    <AppShell
      groups={groups}
      club={club}
      clubs={clubs}
      user={user}
      roleLabel={roleLabel}
      title={route.title}
      activeId={route.activeId}
    >
      {children}
    </AppShell>
  );
}
