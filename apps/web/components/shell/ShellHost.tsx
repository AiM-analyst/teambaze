"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { AppShell } from "./AppShell";
import type { NavGroup } from "./nav-config";
import type { TopbarClub } from "./Topbar";

const ROUTES: Record<string, { title: string; activeId?: string }> = {
  "/overview": { title: "Dashboard", activeId: "overview" },
  "/members": { title: "Membership", activeId: "membership" },
  "/teams": { title: "Teams", activeId: "teams" },
  "/communications": { title: "Communications", activeId: "communications" },
  "/fixtures": { title: "Fixtures & results", activeId: "fixtures-results" },
  "/calendar": { title: "Calendar & training", activeId: "calendar-training" },
  "/seasons": { title: "Seasons", activeId: "seasons" },
  "/payments": { title: "Shop and payments", activeId: "shop-payment-tools" },
  "/reports": { title: "Reports & analytics", activeId: "reports" },
  "/website": { title: "Site content", activeId: "site-content" },
  "/settings": { title: "Settings", activeId: "settings" },
  "/ask-ai": { title: "Ask TeamBaze AI", activeId: "ask-ai" },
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
  const searchParams = useSearchParams();
  const parent = groups.flatMap((group) => group.links).find((link) => pathname.startsWith(`${link.href}/`));
  const focus = searchParams.get("focus");
  const view = searchParams.get("view");
  const section = searchParams.get("section");
  const focusedRoute = pathname === "/website" && focus === "design"
    ? { title: "Design", activeId: "design" }
    : pathname === "/website" && focus === "content"
      ? { title: "Site content", activeId: "site-content" }
      : pathname === "/payments" && focus === "match-fees"
        ? { title: view === "products" ? "Match-fee products" : view === "assignments" ? "Match-fee assignments" : view === "transactions" ? "Match-fee transactions" : "Match fees", activeId: view === "products" ? "match-fee-products" : view === "assignments" ? "match-fee-assignments" : view === "transactions" ? "match-fee-transactions" : "match-fees" }
      : pathname === "/payments" && focus === "shop"
          ? { title: view === "products" ? "Shop products" : view === "assignments" ? "Shop assignments" : view === "transactions" ? "Shop transactions" : view === "problems" ? "Problem payments" : "Shop and payments", activeId: view === "products" ? "shop-products" : view === "assignments" ? "shop-assignments" : view === "transactions" ? "shop-transactions" : view === "problems" ? "shop-problems" : "shop-payment-tools" }
          : pathname === "/payments" && focus === "payment-tools"
            ? { title: view === "payouts" ? "Payouts" : view === "providers" ? "Payment providers" : "VAT invoices", activeId: view === "providers" ? "payment-providers" : view === "vat-invoices" ? "vat-invoices" : "payment-tools" }
          : pathname === "/communications"
            ? { title: view === "sent" ? "Sent" : view === "compose" ? "Compose" : "Conversations", activeId: view === "sent" ? "communications-sent" : view === "compose" ? "communications-compose" : "communications" }
          : pathname === "/settings"
            ? { title: section === "access" ? "Access control" : section === "website" ? "Website settings" : section === "automated" ? "Automated messages" : section === "club" ? "Club information" : section === "navigation" ? "Navigation" : section === "domain" ? "Domain name" : section === "ssl" ? "SSL certificate" : section === "email" ? "Email addresses" : section === "social" ? "Social accounts" : section === "roundup" ? "Weekly roundup emails" : section === "comments" ? "Comments" : section === "seasons" ? "Seasons" : "Settings", activeId: section === "access" ? "settings-access" : section === "website" ? "settings-website" : section === "automated" ? "settings-automated" : section === "club" ? "settings" : section === "navigation" ? "settings-navigation" : section === "domain" ? "settings-domain" : section === "ssl" ? "settings-ssl" : section === "email" ? "settings-email" : section === "social" ? "settings-social" : section === "roundup" ? "settings-roundup" : section === "comments" ? "settings-comments" : section === "seasons" ? "settings-seasons" : "settings" }
          : null;
  const route = focusedRoute ?? ROUTES[pathname] ?? { title: parent?.label ?? fallbackTitle, activeId: parent?.id };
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
