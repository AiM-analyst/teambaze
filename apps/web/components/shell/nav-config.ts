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
  /**
   * Key into the sidebar icon map (NAV_ICONS in Sidebar.tsx). Kept as a plain
   * string so this module stays framework-free — it is imported by the server
   * layout and by unit tests, neither of which should pull in React components.
   */
  icon?: string;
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
    links: [{ id: "overview", label: "Overview", href: "/overview", icon: "LayoutDashboard" }],
  },
  {
    id: "club-management",
    heading: "Club Management",
    links: [
      { id: "members", label: "Members", href: "/members", icon: "Users" },
      { id: "teams", label: "Teams & Squads", href: "/teams", icon: "UsersRound" },
      { id: "calendar", label: "Calendar & Training", href: "/calendar", icon: "CalendarDays" },
      { id: "fixtures", label: "Fixtures & Matchday", href: "/fixtures", icon: "Goal" },
      { id: "seasons", label: "Seasons", href: "/seasons", icon: "Repeat" },
      { id: "payments", label: "Payments & Finance", href: "/payments", icon: "Receipt" },
      { id: "reports", label: "Reports & Analytics", href: "/reports", icon: "ChartColumn" },
      { id: "website", label: "Website Builder", href: "/website", icon: "Globe" },
      { id: "settings", label: "Settings", href: "/settings", icon: "Settings" },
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

/**
 * Coach Workspace navigation.
 *
 * Every href resolves to a real Coach Workspace screen. Links are added as
 * each screen is built — an href to a screen that does not exist would break
 * the "all nav hrefs must resolve" rule, so unbuilt areas are simply absent.
 */
export const COACH_NAV: Array<NavGroup> = [
  {
    id: "core",
    heading: "Core Operations",
    links: [
      { id: "coach-overview", label: "Overview", href: "/coach", icon: "LayoutDashboard" },
      { id: "coach-squads", label: "My Squads", href: "/coach/squads", icon: "UsersRound" },
      { id: "coach-fixtures", label: "Fixtures & Matchday", href: "/coach/fixtures", icon: "Goal" },
      { id: "coach-attendance", label: "Attendance", href: "/coach/attendance", icon: "CalendarDays" },
      { id: "coach-reports", label: "Team Reports", href: "/coach/reports", icon: "ChartColumn" },
    ],
  },
];

/**
 * Player Portal navigation.
 *
 * Every href resolves to a real Player Portal screen. Links are added as
 * each screen is built — an href to a screen that does not exist would break
 * the "all nav hrefs must resolve" rule, so unbuilt areas are simply absent.
 */
export const PLAYER_NAV: Array<NavGroup> = [
  {
    id: "player",
    heading: "Player Portal",
    links: [
      { id: "player-overview", label: "Overview", href: "/player", icon: "LayoutDashboard" },
      { id: "player-profile", label: "My Profile", href: "/player/profile", icon: "Users" },
      { id: "player-squad", label: "My Squad", href: "/player/squad", icon: "UsersRound" },
      { id: "player-training", label: "Training Calendar", href: "/player/training", icon: "CalendarDays" },
      { id: "player-attendance", label: "Attendance", href: "/player/attendance", icon: "CalendarCheck" },
      { id: "player-announcements", label: "Announcements", href: "/player/announcements", icon: "Megaphone" },
      { id: "player-payments", label: "Payments", href: "/player/payments", icon: "Receipt" },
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

/**
 * Permission gate for each Club Admin link. Computed on the SERVER from the
 * active membership's resolved permissions (deny-wins), then handed to the
 * shell as an already-filtered list. Links with no key (Overview, Ask AI) are
 * available to any active member.
 */
export const NAV_REQUIRED_PERMISSION: Record<string, string> = {
  "coach-overview": "club.view",
  "coach-squads": "teams.view",
  "coach-fixtures": "fixtures.view",
  "coach-attendance": "attendance.manage",
  "coach-reports": "fixtures.view",
  members: "members.view",
  teams: "teams.view",
  fixtures: "fixtures.view",
  calendar: "fixtures.view",
  seasons: "fixtures.view",
  payments: "finance.view",
  reports: "reports.view",
  website: "website.view",
  settings: "club.view",
};

/** Pure filter: returns the same design groups with forbidden links removed. */
export function filterNavByPermissions(
  groups: Array<NavGroup>,
  permissions: ReadonlySet<string> | readonly string[],
): Array<NavGroup> {
  const held = permissions instanceof Set ? permissions : new Set(permissions);
  return groups
    .map((group) => ({
      ...group,
      links: group.links.filter((link) => {
        const needed = NAV_REQUIRED_PERMISSION[link.id];
        return !needed || held.has(needed);
      }),
    }))
    .filter((group) => group.links.length > 0);
}
