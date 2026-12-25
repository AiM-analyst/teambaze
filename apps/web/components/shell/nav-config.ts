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
export type NavPermission = string | readonly string[];

export const CLUB_ADMIN_NAV: Array<NavGroup> = [
  {
    id: "dashboard",
    heading: "",
    links: [
      { id: "overview", label: "Dashboard", href: "/overview", icon: "LayoutDashboard" },
      { id: "ask-ai", label: "Ask TeamBaze AI", href: "/ask-ai", icon: "Sparkles" },
    ],
  },
  {
    id: "club",
    heading: "Club",
    links: [
      { id: "membership", label: "Membership", href: "/members?view=dashboard", icon: "Users" },
      { id: "teams", label: "Teams", href: "/teams", icon: "UsersRound" },
    ],
  },
  {
    id: "matchday",
    heading: "Match Day",
    links: [
      { id: "fixtures-results", label: "Fixtures And Results", href: "/fixtures", icon: "Goal" },
      { id: "calendar-training", label: "Calendar And Training", href: "/calendar", icon: "CalendarDays" },
      { id: "seasons", label: "Seasons", href: "/seasons", icon: "Repeat" },
    ],
  },
  {
    id: "communication",
    heading: "Communications",
    links: [
      { id: "communications", label: "Conversations", href: "/communications", icon: "MessageCircle" },
      { id: "communications-sent", label: "Sent", href: "/communications?view=sent", icon: "Send" },
      { id: "communications-compose", label: "Compose", href: "/communications?view=compose", icon: "PenLine" },
    ],
  },
  {
    id: "website",
    heading: "Website",
    links: [
      { id: "design", label: "Design", href: "/website?focus=design", icon: "Palette" },
      { id: "site-content", label: "Site Content", href: "/website?focus=content", icon: "FileText" },
      { id: "settings-website", label: "Website Settings", href: "/settings?section=website", icon: "Globe" },
      { id: "settings-navigation", label: "Navigation", href: "/settings?section=navigation", icon: "Menu" },
      { id: "settings-domain", label: "Domain Name", href: "/settings?section=domain", icon: "Link2" },
      { id: "settings-ssl", label: "SSL Certificate", href: "/settings?section=ssl", icon: "LockKeyhole" },
      { id: "settings-social", label: "Social Accounts", href: "/settings?section=social", icon: "Share2" },
    ],
  },
  {
    id: "shop-payments",
    heading: "Shop And Payments",
    links: [
      { id: "shop-payment-tools", label: "Dashboard", href: "/payments", icon: "CreditCard" },
      { id: "shop-products", label: "Products", href: "/payments?focus=shop&view=products", icon: "ShoppingBag" },
      { id: "shop-assignments", label: "Assignments", href: "/payments?focus=shop&view=assignments", icon: "Send" },
      { id: "shop-transactions", label: "Transactions", href: "/payments?focus=shop&view=transactions", icon: "Receipt" },
      { id: "shop-problems", label: "Problem Payments", href: "/payments?focus=shop&view=problems", icon: "TriangleAlert" },
    ],
  },
  {
    id: "match-fees",
    heading: "Match Fees",
    links: [
      { id: "match-fees", label: "Dashboard", href: "/payments?focus=match-fees", icon: "CircleDollarSign" },
      { id: "match-fee-products", label: "Products", href: "/payments?focus=match-fees&view=products", icon: "ShoppingBag" },
      { id: "match-fee-assignments", label: "Assignments", href: "/payments?focus=match-fees&view=assignments", icon: "Send" },
      { id: "match-fee-transactions", label: "Transactions", href: "/payments?focus=match-fees&view=transactions", icon: "Receipt" },
    ],
  },
  {
    id: "payment-tools",
    heading: "Payment Tools",
    links: [
      { id: "payment-tools", label: "Payouts", href: "/payments?focus=payment-tools&view=payouts", icon: "CircleDollarSign" },
      { id: "payment-providers", label: "Payments Providers", href: "/payments?focus=payment-tools&view=providers", icon: "CreditCard" },
      { id: "vat-invoices", label: "VAT Invoices", href: "/payments?focus=payment-tools&view=vat-invoices", icon: "FileText" },
    ],
  },
  {
    id: "engagement",
    heading: "Engagement",
    links: [
      { id: "reports", label: "Reports And Analytics", href: "/reports", icon: "ChartColumn" },
    ],
  },
  {
    id: "settings",
    heading: "Settings",
    links: [
      { id: "settings-access", label: "Access Control", href: "/settings?section=access", icon: "ShieldCheck" },
      { id: "settings-automated", label: "Automated Messages", href: "/settings?section=automated", icon: "Bot" },
      { id: "settings", label: "Club Information", href: "/settings?section=club", icon: "Building2" },
      { id: "settings-email", label: "Email Addresses", href: "/settings?section=email", icon: "Mail" },
      { id: "settings-roundup", label: "Weekly Roundup Emails", href: "/settings?section=roundup", icon: "CalendarClock" },
      { id: "settings-comments", label: "Comments", href: "/settings?section=comments", icon: "MessageSquare" },
      { id: "settings-seasons", label: "Seasons", href: "/settings?section=seasons", icon: "Repeat" },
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
      { id: "coach-communications", label: "Communications", href: "/coach/communications", icon: "Megaphone" },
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
      { id: "player-announcements", label: "Communications", href: "/player/announcements", icon: "Megaphone" },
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
export const NAV_REQUIRED_PERMISSION: Record<string, NavPermission> = {
  "coach-overview": "club.view",
  "coach-squads": "teams.view",
  "coach-fixtures": "fixtures.view",
  "coach-attendance": "attendance.manage",
  "coach-reports": "fixtures.view",
  membership: "members.view",
  teams: "teams.view",
  communications: "club.view",
  "communications-sent": ["club.view", "club.manage"],
  "communications-compose": ["club.view", "club.manage"],
  "fixtures-results": "fixtures.view",
  "calendar-training": "fixtures.view",
  seasons: "fixtures.view",
  "payments-finance": "finance.view",
  "match-fees": "finance.view",
  "shop-payment-tools": "finance.view",
  "shop-products": "finance.view",
  "shop-assignments": "finance.view",
  "shop-transactions": "finance.view",
  "shop-problems": "finance.view",
  "match-fee-products": "finance.view",
  "match-fee-assignments": "finance.view",
  "match-fee-transactions": "finance.view",
  "payment-tools": "finance.view",
  "payment-providers": "finance.view",
  "vat-invoices": "finance.view",
  reports: "reports.view",
  design: "website.view",
  "site-content": "website.view",
  settings: "club.view",
  "settings-access": "club.view",
  "settings-website": ["club.view", "website.view"],
  "settings-automated": ["club.view", "club.manage"],
  "settings-navigation": ["club.view", "website.manage"],
  "settings-domain": ["club.view", "website.manage"],
  "settings-ssl": ["club.view", "website.view"],
  "settings-email": "club.view",
  "settings-social": ["club.view", "website.view"],
  "settings-roundup": ["club.view", "club.manage"],
  "settings-comments": "club.view",
  "settings-seasons": ["club.view", "fixtures.view"],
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
        return !needed || (Array.isArray(needed) ? needed.every((permission) => held.has(permission)) : held.has(needed));
      }),
    }))
    .filter((group) => group.links.length > 0);
}
