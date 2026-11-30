/* Sidebar navigation configs.
 * Club Admin grouping matches the approved Dashboard screenshot (node 1:836):
 * OVERVIEW (Overview) + CLUB MANAGEMENT (Members, Teams, Fixtures, Payments,
 * Reports, Settings). Calendar, Seasons, and Website links extend the same
 * group to cover the stakeholder demo areas — no backend behind them.
 * Other roles reuse the same shape — stub groups only, selected via the
 * `role` prop. NO permission logic in Phase 0 / demo. */

export interface NavLink {
  id: string;
  label: string;
  href: string;
}

export interface NavGroup {
  id: string;
  heading: string;
  links: Array<NavLink>;
}

export type ShellRole = "club-admin" | "league-admin" | "coach" | "member";

export const CLUB_ADMIN_NAV: Array<NavGroup> = [
  {
    id: "overview",
    heading: "Overview",
    links: [{ id: "overview", label: "Overview", href: "/overview" }],
  },
  {
    id: "club-management",
    heading: "Club Management",
    links: [
      { id: "members", label: "Members", href: "/members" },
      { id: "teams", label: "Teams & Squads", href: "/teams" },
      { id: "fixtures", label: "Fixtures & Results", href: "/fixtures" },
      { id: "calendar", label: "Calendar & Training", href: "/calendar" },
      { id: "seasons", label: "Seasons", href: "/seasons" },
      { id: "payments", label: "Payments & Finance", href: "/payments" },
      { id: "reports", label: "Reports & Analytics", href: "/reports" },
      { id: "website", label: "Website", href: "/website" },
      { id: "settings", label: "Settings", href: "/settings" },
    ],
  },
];

/* Shell frame (node 3:6099) group names for the league-side IA. */
export const LEAGUE_ADMIN_NAV: Array<NavGroup> = [
  {
    id: "overview",
    heading: "Overview",
    links: [{ id: "league-dashboard", label: "League Dashboard", href: "/overview" }],
  },
  {
    id: "organisation",
    heading: "Organisation",
    links: [
      { id: "profile", label: "League Profile", href: "/overview" },
      { id: "programmes", label: "Sport Programmes", href: "/overview" },
      { id: "clubs", label: "Clubs & Participants", href: "/overview" },
    ],
  },
  {
    id: "competitions",
    heading: "Competitions",
    links: [
      { id: "competitions", label: "Competitions", href: "/overview" },
      { id: "fixtures", label: "Fixtures & Scheduling", href: "/overview" },
      { id: "results", label: "Results & Standings", href: "/overview" },
    ],
  },
  {
    id: "administration",
    heading: "Administration",
    links: [
      { id: "reports", label: "Reports & Compliance", href: "/overview" },
      { id: "settings", label: "League Settings", href: "/overview" },
    ],
  },
];

export const COACH_NAV: Array<NavGroup> = [
  {
    id: "core",
    heading: "Core Operations",
    links: [
      { id: "dashboard", label: "Dashboard", href: "/overview" },
      { id: "squads", label: "My Squads", href: "/overview" },
      { id: "fixtures", label: "Fixtures & Events", href: "/overview" },
    ],
  },
  {
    id: "program",
    heading: "Sport Program",
    links: [
      { id: "sessions", label: "Training Sessions", href: "/overview" },
      { id: "availability", label: "Availability", href: "/overview" },
    ],
  },
];

export const MEMBER_NAV: Array<NavGroup> = [
  {
    id: "core",
    heading: "Core Operations",
    links: [
      { id: "dashboard", label: "Dashboard", href: "/overview" },
      { id: "schedule", label: "My Schedule", href: "/overview" },
      { id: "dues", label: "Dues & Payments", href: "/overview" },
    ],
  },
];

export const NAV_BY_ROLE: Record<ShellRole, Array<NavGroup>> = {
  "club-admin": CLUB_ADMIN_NAV,
  "league-admin": LEAGUE_ADMIN_NAV,
  coach: COACH_NAV,
  member: MEMBER_NAV,
};
