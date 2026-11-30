"use client";

import { usePathname } from "next/navigation";
import { AppShell } from "./AppShell";

/* Maps dashboard routes to Topbar titles + sidebar highlight.
 * Unknown routes fall back to a neutral title with nothing highlighted. */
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

export function ShellHost({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const route = ROUTES[pathname] ?? { title: "Club Admin" };
  return (
    <AppShell role="club-admin" title={route.title} activeId={route.activeId}>
      {children}
    </AppShell>
  );
}
