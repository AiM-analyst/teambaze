"use client";

import { usePathname } from "next/navigation";
import { AppShell } from "./AppShell";
import type { NavGroup } from "./nav-config";
import type { TopbarClub } from "./Topbar";

const ROUTES: Record<string, { title: string; activeId?: string }> = {
  "/overview": { title: "Overview", activeId: "overview" },
  "/members": { title: "Members", activeId: "members" },
  "/teams": { title: "Teams & Squads", activeId: "teams" },
  "/communications": { title: "Communications", activeId: "communications" },
  "/fixtures": { title: "Fixtures & Results", activeId: "fixtures" },
  "/calendar": { title: "Calendar & Training", activeId: "calendar" },
  "/seasons": { title: "Seasons", activeId: "seasons" },
  "/payments": { title: "Payments & Finance", activeId: "payments" },
  "/reports": { title: "Reports & Analytics", activeId: "reports" },
  "/website": { title: "Website", activeId: "website" },
  "/settings": { title: "Settings", activeId: "settings" },
  "/ask-ai": { title: "Ask TeamBaze AI" },
  "/coach/manager": { title: "Team Manager", activeId: "coach-overview" },
  "/coach": { title: "Coach Overview", activeId: "coach-overview" },
  "/coach/squads": { title: "My Squads", activeId: "coach-squads" },
  "/coach/fixtures": { title: "Fixtures & Matchday", activeId: "coach-fixtures" },
};

export interface ShellHostProps {
  groups: NavGroup[];
  club: { id: string; name: string; logoUrl: string | null; primaryColour?: string | null; secondaryColour?: string | null };
  clubAdmin?: boolean;
  clubs: TopbarClub[];
  user: { name: string; email: string; initials: string; profileImageUrl?: string | null };
  roleLabel: string;
  /** Topbar title for routes not in the map (detail pages, e.g. a squad). */
  fallbackTitle?: string;
  children: React.ReactNode;
}

/** Client-only concern: which route is active. All security data is server-provided. */
export function ShellHost({
  groups,
  clubAdmin,
  club,
  clubs,
  user,
  roleLabel,
  fallbackTitle = "Club Admin",
  children,
}: ShellHostProps) {
  const pathname = usePathname();
  const parent = groups.flatMap((group) => group.links).find((link) => pathname.startsWith(`${link.href}/`));
  const route = ROUTES[pathname] ?? { title: parent?.label ?? fallbackTitle, activeId: parent?.id };
  return (
    <AppShell
      groups={groups}
      clubAdmin={clubAdmin}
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
