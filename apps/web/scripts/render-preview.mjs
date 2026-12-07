/**
 * Static render harness for the Club Admin screens.
 *
 * The sandbox this repo is developed in cannot finish `next build` (the build
 * process is reaped before it completes), so this script renders the same
 * markup the pages produce — with representative data — into a single HTML
 * file that can be opened in a browser to check the design.
 *
 * It is a DEVELOPMENT AID only. It is not imported by the app, it does not
 * touch the database, and it must never be treated as proof that a page works
 * end to end. Real verification is `next build` + a signed-in browser session.
 *
 * Usage: node scripts/render-preview.mjs [outfile]
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as Lucide from "lucide-react";

const here = dirname(fileURLToPath(import.meta.url));
const web = resolve(here, "..");
const repo = resolve(web, "../..");

const cssFiles = [
  resolve(web, "styles/tokens.css"),
  resolve(web, "styles/globals.css"),
  resolve(repo, "packages/ui/src/all.css"),
  resolve(web, "components/shell/Sidebar.css"),
  resolve(web, "components/shell/Topbar.css"),
  resolve(web, "components/shell/AppShell.css"),
  resolve(web, "components/demo/demo.css"),
  resolve(web, "app/dashboard.css"),
  resolve(web, "components/members/members.css"),
  resolve(web, "components/teams/teams.css"),
];

/**
 * Read a stylesheet and inline any relative `@import "./x.css";` it contains.
 * `@import` is only legal at the very top of a stylesheet, so leaving the
 * barrel's imports in place would invalidate everything after them.
 */
function loadCss(file, seen = new Set()) {
  if (seen.has(file)) return "";
  seen.add(file);
  const source = readFileSync(file, "utf8");
  return source.replace(/@import\s+"([^"]+)"\s*;/g, (_, spec) => {
    if (!spec.startsWith(".")) return ""; // remote imports are not inlined
    return loadCss(resolve(dirname(file), spec), seen);
  });
}

const css = cssFiles.map((f) => loadCss(f)).join("\n");

/* ------------------------------------------------------------------ data */

const club = { name: "Apex Athletic Club", slug: "apex-athletic" };
const user = { name: "Alex Morgan", initials: "AM", role: "Club Admin" };

const nav = [
  {
    heading: "Overview",
    links: [{ label: "Overview", icon: "LayoutDashboard", active: true }],
  },
  {
    heading: "Club Management",
    links: [
      { label: "Members", icon: "Users" },
      { label: "Teams & Squads", icon: "UsersRound" },
      { label: "Calendar & Training", icon: "CalendarDays" },
      { label: "Fixtures & Matchday", icon: "Goal" },
      { label: "Seasons", icon: "Repeat" },
      { label: "Payments & Finance", icon: "Receipt" },
      { label: "Reports & Analytics", icon: "ChartColumn" },
      { label: "Website Builder", icon: "Globe" },
      { label: "Settings", icon: "Settings" },
    ],
  },
];

/**
 * Render a real lucide icon to static SVG markup, so the preview shows the
 * same artwork the app ships rather than a font ligature.
 */
/* Some call sites still pass Material Symbol names; resolve them so the
   preview never silently falls back to a chevron. */
const LIGATURES = {
  add: "Plus", add_circle: "PlusCircle", arrow_upward: "ArrowUp",
  article: "FileText", auto_awesome: "Sparkles", calendar_clock: "CalendarClock",
  calendar_month: "CalendarDays", calendar_today: "CalendarDays",
  chevron_right: "ChevronRight", domain: "Building2", emoji_events: "Trophy",
  event: "CalendarCheck", event_repeat: "Repeat", fact_check: "ClipboardCheck",
  file_download: "FileDown", fitness_center: "Dumbbell", group: "User",
  groups: "Users", history: "History", how_to_reg: "UserCheck", menu: "Menu",
  military_tech: "Medal", outbox: "CircleDollarSign", payments: "CreditCard",
  person_add: "UserPlus", person_check: "UserCheck", public: "Globe",
  receipt_long: "Receipt", rocket_launch: "Rocket", schedule: "Clock",
  scoreboard: "Table2", send: "Send", shield: "ShieldCheck", sports: "Volleyball",
  sports_cricket: "Goal", sync: "RefreshCw", terminal: "Terminal",
  trending_up: "TrendingUp", unfold_more: "ChevronsUpDown", visibility: "Eye",
};

const icon = (name, size = 20) => {
  const key = LIGATURES[name] ?? name;
  const Cmp = Lucide[key];
  if (!Cmp) throw new Error(`render-preview: unknown icon "${name}"`);
  return renderToStaticMarkup(createElement(Cmp, { size }));
};

const sidebar = () => `
<aside class="tb-sidebar">
  <div class="tb-sidebar__top">
    <div class="tb-sidebar__brand">
      <span class="tb-sidebar__mark">TB</span>
      <span class="tb-sidebar__wordmark">TeamBaze</span>
    </div>
    <div class="tb-sidebar__clubwrap">
      <button class="tb-sidebar__club">
        <span class="tb-sidebar__clubmark">A</span>
        <span class="tb-sidebar__clubtext">
          <span class="tb-sidebar__clubname">${club.name}</span>
          <span class="tb-sidebar__clubmeta">Active club</span>
        </span>
        ${icon("ChevronsUpDown")}
      </button>
    </div>
    <div class="tb-sidebar__aiwrap">
      <a class="tb-sidebar__ai" href="#">
        <span class="tb-sidebar__ai-label">${icon("Sparkles")}Ask TeamBaze AI</span>
        <span class="tb-sidebar__ai-dot"></span>
      </a>
    </div>
    <nav class="tb-sidebar__nav">
      ${nav
        .map(
          (g) => `
      <div class="tb-sidebar__group">
        <h2 class="tb-sidebar__heading">${g.heading}</h2>
        <ul class="tb-sidebar__list">
          ${g.links
            .map(
              (l) => `<li><a class="tb-sidebar__link${l.active ? " tb-sidebar__link--active" : ""}" href="#">
              ${icon(l.icon)}<span>${l.label}</span></a></li>`,
            )
            .join("")}
        </ul>
      </div>`,
        )
        .join("")}
    </nav>
  </div>
  <div class="tb-sidebar__foot">
    <div class="tb-sidebar__profile">
      <span class="tb-sidebar__avatar">${user.initials}</span>
      <div class="tb-sidebar__who">
        <p class="tb-sidebar__name">${user.name}</p>
        <p class="tb-sidebar__role">${user.role}</p>
      </div>
    </div>
    <p class="tb-sidebar__powered">Everything Behind the Game.</p>
  </div>
</aside>`;

const topbar = (title) => `
<header class="tb-topbar">
  <button class="tb-topbar__menu">${icon("Menu")}</button>
  <div class="tb-topbar__lead">
    <div class="tb-topbar__crumbs">
      <span class="tb-topbar__crumb">Dashboard</span>
      <span class="tb-topbar__sep">${icon("ChevronRight", 16)}</span>
      <h1 class="tb-topbar__title">${title}</h1>
    </div>
    <span class="tb-topbar__context">
      <span class="tb-topbar__context-dot"></span>${club.name}
    </span>
  </div>
  <div class="tb-topbar__search">
    <div class="tb-search"><input class="tb-input" placeholder="Search fixtures, athletes..." /></div>
  </div>
  <div class="tb-topbar__actions">
    <button class="tb-btn tb-btn--secondary tb-btn--sm">${club.name}</button>
    <button class="tb-btn tb-btn--secondary tb-btn--sm">${user.name}</button>
  </div>
</header>`;

const shell = (title, body) => `
<div class="tb-shell">
  <div class="tb-shell__sidebar">${sidebar()}</div>
  <div class="tb-shell__main">
    ${topbar(title)}
    <main class="tb-shell__content">${body}</main>
  </div>
</div>`;

/* --------------------------------------------------------------- helpers */

const kpi = (label, value, sub, iconName, tone) => `
<div class="tb-stat">
  <div class="tb-row" style="justify-content:space-between;align-items:flex-start">
    <div>
      <span class="tb-stat__label">${label}</span>
      <div class="tb-stat__value">${value}</div>
    </div>
    <span class="tb-dash-kpiicon"${tone ? ` style="${tone}"` : ""}>${icon(iconName)}</span>
  </div>
  <p class="tb-stat__sub">${sub}</p>
</div>`;

const badge = (tone, text) => `<span class="tb-badge tb-badge--${tone}">${text}</span>`;

const copilot = (title, sub, chips) => `
<section class="tb-dash-copilot">
  <div class="tb-dash-copilot__glow"></div>
  <div class="tb-dash-copilot__inner">
    <div class="tb-dash-copilot__head">
      <div class="tb-row" style="gap:var(--d-space-sm)">
        <span class="tb-dash-copilot__badge">${icon("Sparkles")}</span>
        <div>
          <div class="tb-row" style="gap:var(--d-space-xs)">
            <p class="tb-dash-copilot__title">${title}</p>
            <span class="tb-dash-copilot__tag">Copilot Beta</span>
          </div>
          <p class="tb-dash-copilot__sub">${sub}</p>
        </div>
      </div>
      <span class="tb-dash-copilot__status">
        <span class="tb-dash-copilot__dot"></span>${club.name}: live data connected
      </span>
    </div>
    <div class="tb-dash-copilot__inputrow">
      ${icon("Terminal")}
      <input class="tb-dash-copilot__input" placeholder="Ask me to manage your club, assign coaches, check availability, or send invoice blasts..." />
      <button class="tb-dash-copilot__send">${icon("ArrowUp")}</button>
    </div>
    <div class="tb-dash-copilot__chips">
      <span class="tb-dash-copilot__status" style="text-transform:uppercase;letter-spacing:.08em">Quick prompts:</span>
      ${chips.map((c) => `<span class="tb-dash-copilot__chip">${c}</span>`).join("")}
    </div>
  </div>
</section>`;

const datePill = (dow, day, mon) => `
<div class="tb-dash-datepill">
  <span class="tb-dash-datepill__dow">${dow}</span>
  <span class="tb-dash-datepill__day">${day}</span>
  <span class="tb-dash-datepill__mon">${mon}</span>
</div>`;

/* ---------------------------------------------------------------- screens */

const overview = () => `
<div class="tb-page">
  <header class="tb-page__head">
    <div>
      <h1>Good morning, Alex</h1>
      <p>Here's what's happening with ${club.name} today.</p>
    </div>
    <div class="tb-dash-toolbar">
      <span class="tb-dash-select">${icon("CalendarDays")}Mon, 7 Dec 2026</span>
      <span class="tb-dash-select">${icon("ShieldCheck")}All Teams (6)</span>
    </div>
  </header>

  ${copilot(
    "Ask TeamBaze",
    "Natural language club operations copilot &amp; instant automation",
    [
      "Who is unavailable for the next match?",
      "Create a training session",
      "Show outstanding member fees",
    ],
  )}

  <section class="tb-kpis">
    ${kpi("Total Members", "412", "348 active · 42 staff · 22 guardians", "group")}
    ${kpi("Teams", "6", "Squads registered in this club", "sports")}
    ${kpi("Upcoming Fixtures", "9", "Matches still to be played", "event")}
    ${kpi(
      "Pending Applications",
      "3",
      "Registration applications awaiting a decision",
      "receipt_long",
      "background:var(--d-error-container);color:var(--d-error)",
    )}
  </section>

  <div class="tb-split">
    <div class="tb-stack">
      <div class="tb-card">
        <div class="tb-cardhead">
          <div>
            <div class="tb-row" style="gap:var(--d-space-xs)">
              <h2>Recent Registrations</h2>${badge("slate", "5 latest")}
            </div>
            <p class="tb-dash-caption">Newest memberships in this club</p>
          </div>
          <a class="tb-link" href="#">View Members</a>
        </div>
        <ul class="tb-list">
          ${[
            ["Marcus Chen", "Joined Today · m.chen@apexcricket.org", "active", "mint"],
            ["Tariq Mahmood", "Joined Yesterday · t.mahmood@apexcricket.org", "active", "mint"],
            ["Sara Jenkins", "Joined 2 days ago · s.jenkins@apexcricket.org", "pending", "warning"],
            ["Daniel Okafor", "Joined 4 days ago · d.okafor@apexcricket.org", "active", "mint"],
            ["Priya Raman", "Joined 6 days ago · p.raman@apexcricket.org", "suspended", "danger"],
          ]
            .map(
              ([n, s, st, tone]) => `
          <li class="tb-list__item">
            <div class="tb-list__main">
              <p class="tb-list__title">${n}</p>
              <p class="tb-list__sub">${s}</p>
            </div>
            ${badge(tone, st)}
          </li>`,
            )
            .join("")}
        </ul>
      </div>

      <div class="tb-card">
        <div class="tb-cardhead">
          <div>
            <h2>Membership Breakdown</h2>
            <p class="tb-dash-caption">Status of every membership in this club</p>
          </div>
          <a class="tb-link" href="#">Manage Members</a>
        </div>
        <dl class="tb-kv">
          <dt>Active</dt><dd>348</dd>
          <dt>Pending approval</dt><dd>42</dd>
          <dt>Suspended</dt><dd>22</dd>
          <dt>All memberships</dt><dd>412</dd>
          <dt>Registration applications</dt><dd>3 pending</dd>
        </dl>
      </div>
    </div>

    <div class="tb-stack">
      <div class="tb-card">
        <div class="tb-cardhead">
          <div>
            <h2>Club Snapshot</h2>
            <p class="tb-dash-caption">Live counts for ${club.name}</p>
          </div>
          <a class="tb-link" href="#">Fixtures</a>
        </div>
        <dl class="tb-kv">
          <dt>Teams</dt><dd>6</dd>
          <dt>Upcoming fixtures</dt><dd>9</dd>
          <dt>Club</dt><dd>${club.name}</dd>
        </dl>
        <p class="tb-dash-caption" style="margin-top:var(--d-space-md)">
          <a class="tb-link" href="#">Open club finance</a>
        </p>
      </div>

      <div class="tb-card">
        <div class="tb-cardhead">
          <div>
            <h2>Recent Activity</h2>
            <p class="tb-dash-caption">Audited changes in this club</p>
          </div>
          <a class="tb-link" href="#">Security</a>
        </div>
        <div class="tb-dash-timeline">
          ${[
            ["New member added", "Today", "Alex Morgan"],
            ["Membership approved", "Yesterday", "Alex Morgan"],
            ["Roles changed", "2 days ago", "Alex Morgan"],
            ["Two-factor authentication enabled", "4 days ago", "Alex Morgan"],
          ]
            .map(
              ([t, when, who]) => `
          <div class="tb-dash-timeline__item">
            <span class="tb-dash-timeline__icon">${icon("History", 16)}</span>
            <div class="tb-dash-timeline__body">
              <div class="tb-dash-timeline__head">
                <span class="tb-dash-timeline__title">${t}</span>
                <span class="tb-dash-timeline__time">${when}</span>
              </div>
              <p class="tb-dash-timeline__text">${who}</p>
            </div>
          </div>`,
            )
            .join("")}
        </div>
      </div>
    </div>
  </div>
</div>`;

const members = () => `
<div class="tb-page">
  <div class="tb-page__head">
    <div>
      <div class="tb-row" style="gap:var(--d-space-sm)">
        <h1>Members</h1>${badge("mint", "Directory Live")}
      </div>
      <p>Manage your club's players, coaching staff, medical personnel, and guardians.</p>
    </div>
    <div class="tb-dash-toolbar">
      <div class="tb-dash-tabs">
        <button class="tb-dash-tab tb-dash-tab--active"><span>All</span><span class="tb-dash-tab__count">412</span></button>
        <button class="tb-dash-tab"><span>Players</span></button>
        <button class="tb-dash-tab"><span>Coaches</span></button>
        <button class="tb-dash-tab"><span>Guardians</span></button>
      </div>
      <div class="tb-member-head__actions">
        <button class="tb-btn tb-btn--secondary tb-btn--md">${icon("FileDown", 18)}Import CSV</button>
        <button class="tb-btn tb-btn--primary tb-btn--md">${icon("UserPlus")}Add Member</button>
      </div>
    </div>
  </div>

  ${copilot("TeamBaze Copilot", "Neural squad intelligence", [
    "&ldquo;Unassigned players&rdquo;",
    "&ldquo;Missing emergency contacts&rdquo;",
    "&ldquo;Squad availability for Saturday&rdquo;",
  ])}

  <div class="tb-member-toolbar">
    <div class="tb-field"><label class="tb-field__label">Search members</label>
      <input class="tb-input" placeholder="Search by name, email, membership number, or role..." /></div>
    <div class="tb-field"><label class="tb-field__label">Status</label>
      <select class="tb-input tb-select"><option>All statuses</option></select></div>
    <div class="tb-field"><label class="tb-field__label">Type</label>
      <select class="tb-input tb-select"><option>All types</option></select></div>
  </div>

  <div class="tb-table-wrap">
    <table class="tb-table">
      <thead><tr>
        <th>Athlete / Staff</th><th>Role &amp; Badge</th><th>Type</th><th>Status</th><th>Joined</th><th>Actions</th>
      </tr></thead>
      <tbody>
        ${[
          ["Marcus Chen", "m.chen@apexcricket.org • ID: APX-CRK-104", "Player", "Player", "active", "mint", "12 Nov 2026"],
          ["Tariq Mahmood", "t.mahmood@apexcricket.org • ID: APX-STF-012", "Coach", "Staff", "active", "mint", "3 Sep 2026"],
          ["Sara Jenkins", "s.jenkins@apexcricket.org • ID: APX-CRK-118", "Player", "Player", "pending", "warning", "2 Dec 2026"],
          ["Daniel Okafor", "d.okafor@apexcricket.org • ID: APX-CRK-092", "Team Manager", "Staff", "active", "mint", "18 Aug 2026"],
          ["Priya Raman", "p.raman@apexcricket.org • ID: APX-CRK-131", "Parent", "Parent", "suspended", "danger", "1 Dec 2026"],
        ]
          .map(([n, meta, role, type, st, tone, joined]) => {
            const ini = n
              .split(" ")
              .map((p) => p[0])
              .join("");
            return `
        <tr>
          <td>
            <button class="tb-member-name">
              <span class="tb-member-avatar">${ini}</span>
              <span class="tb-member-id">
                <span class="tb-member-id__name">${n}</span>
                <span class="tb-member-id__meta">${meta}</span>
              </span>
            </button>
          </td>
          <td><span class="tb-member-role">${role}</span></td>
          <td><span class="tb-member-type">${type}</span></td>
          <td>${badge(tone, st)}</td>
          <td><span class="tb-member-muted">${joined}</span></td>
          <td><span class="tb-member-actions">
            <button class="tb-member-iconbtn">${icon("Eye")}</button>
            <button class="tb-btn tb-btn--secondary tb-btn--sm">Details</button>
          </span></td>
        </tr>`;
          })
          .join("")}
      </tbody>
    </table>
  </div>
</div>`;

const teams = () => `
<div class="tb-page">
  <div class="tb-page__head">
    <div>
      <div class="tb-row" style="gap:var(--d-space-sm)">
        <h1>Teams &amp; Squads</h1>${badge("mint", "Active")}
      </div>
      <p>Organise your club, manage squad membership, and keep every team ready for the season.</p>
    </div>
    <div class="tb-dash-toolbar">
      <span class="tb-dash-select">${icon("Goal")}Current season</span>
      <button class="tb-btn tb-btn--primary tb-btn--md">${icon("Plus")}Create Squad</button>
    </div>
  </div>

  <section class="tb-kpis">
    ${kpi("Total Squads", "6", "5 active squads", "groups")}
    ${kpi("Active Players", "114", "Rostered across club teams", "person_check")}
    ${kpi("Coaching Staff", "12", "Assigned to squads", "sports")}
  </section>

  <div class="tb-card">
    <div class="tb-cardhead">
      <div><h2>Squads</h2><p class="tb-dash-caption">Every team registered in this club</p></div>
      ${badge("slate", "6 total")}
    </div>
    <div class="tb-team-grid">
      ${[
        ["First XI", "Senior", "active", "mint", 18, 3],
        ["U-18 Premier", "U18", "active", "mint", 22, 2],
        ["U-16 Colts", "U16", "active", "mint", 20, 2],
        ["U-14 Academy", "U14", "active", "mint", 24, 2],
        ["Development XI", "Senior", "active", "mint", 16, 2],
        ["U-12 Juniors", "U12", "inactive", "slate", 14, 1],
      ]
        .map(
          ([name, age, st, tone, players, coaches]) => `
      <article class="tb-team-card">
        <div class="tb-team-card__head">
          <span class="tb-team-card__mark">${name[0]}</span>
          <div class="tb-team-card__title"><h3>${name}</h3><p>${age}</p></div>
          ${badge(tone, st)}
        </div>
        <dl class="tb-team-card__stats">
          <div><dt>Players</dt><dd>${players}</dd></div>
          <div><dt>Coaches</dt><dd>${coaches}</dd></div>
        </dl>
        <button class="tb-btn tb-btn--secondary tb-btn--md">Manage squad</button>
      </article>`,
        )
        .join("")}
    </div>
  </div>
</div>`;

const calendar = () => {
  const days = [
    ["Mon", 7, [["18:00", "U-16 Nets", "U-16 Colts"]]],
    ["Tue", 8, []],
    ["Wed", 9, [["17:30", "First XI Fielding", "First XI"], ["19:00", "U-14 Skills", "U-14 Academy"]]],
    ["Thu", 10, [["18:15", "U-18 Strength", "U-18 Premier"]]],
    ["Fri", 11, []],
    ["Sat", 12, [["09:00", "Matchday Warm-up", "First XI"]]],
    ["Sun", 13, []],
  ];
  return `
<div class="tb-page">
  <div class="tb-page__head">
    <div>
      <div class="tb-row" style="gap:var(--d-space-sm)">
        <h1>Calendar &amp; Training</h1>${badge("mint", "Live Ops")}
      </div>
      <p>Plan club activities, coordinate training, and keep athletes and coaches in sync.</p>
    </div>
    <div class="tb-dash-toolbar">
      <span class="tb-dash-select">${icon("Repeat")}Current season</span>
      <span class="tb-dash-select">${icon("CalendarDays")}7 Dec – 13 Dec</span>
    </div>
  </div>

  <section class="tb-kpis">
    ${kpi("Scheduled Events", "14", "5 in the current week", "calendar_month")}
    ${kpi("Upcoming", "11", "Sessions still to run", "calendar_clock")}
    ${kpi("Squads Active", "4", "Squads with sessions this week", "fitness_center")}
  </section>

  <div class="tb-card">
    <div class="tb-cardhead">
      <div><h2>This Week</h2><p class="tb-dash-caption">Training sessions recorded for ${club.name}</p></div>
      ${badge("slate", "5 sessions")}
    </div>
    <div class="tb-cal-grid">
      ${days
        .map(
          ([dow, num, sessions], i) => `
      <div class="tb-cal-day${i === 0 ? " tb-cal-day--today" : ""}">
        <div class="tb-cal-day__head">
          <span class="tb-cal-day__dow">${dow}</span>
          <span class="tb-cal-day__num">${num}</span>
        </div>
        <div class="tb-cal-day__body">
          ${
            sessions.length === 0
              ? '<span class="tb-cal-day__empty">—</span>'
              : sessions
                  .map(
                    ([time, title, team]) => `
          <div class="tb-cal-chip">
            <span class="tb-cal-chip__time">${time}</span>
            <span class="tb-cal-chip__title">${title}</span>
            <span class="tb-cal-chip__team">${team}</span>
          </div>`,
                  )
                  .join("")
          }
        </div>
      </div>`,
        )
        .join("")}
    </div>
  </div>

  <div class="tb-card">
    <div class="tb-cardhead">
      <div><h2>All Training Sessions</h2><p class="tb-dash-caption">Every session recorded for this club</p></div>
      ${badge("slate", "14 recorded")}
    </div>
    <ul class="tb-list">
      ${[
        ["Mon", 7, "Dec", "18:00", "U-16 Colts", "U-16 Nets", "scheduled", "mint"],
        ["Wed", 9, "Dec", "17:30", "First XI", "First XI Fielding", "scheduled", "mint"],
        ["Thu", 10, "Dec", "18:15", "U-18 Premier", "U-18 Strength", "scheduled", "mint"],
      ]
        .map(
          ([dow, day, mon, time, team, title, st, tone]) => `
      <li class="tb-dash-row">
        <div class="tb-dash-row__main">
          ${datePill(dow, day, mon)}
          <div class="tb-dash-row__body">
            <div class="tb-dash-row__meta"><span>${time}</span><span>•</span><span>${team}</span></div>
            <p class="tb-dash-row__title">${title}</p>
            <p class="tb-dash-row__sub">${icon("Clock", 16)}${day} ${mon} 2026</p>
          </div>
        </div>
        <div class="tb-dash-row__side">${badge(tone, st)}</div>
      </li>`,
        )
        .join("")}
    </ul>
  </div>
</div>`;
};

const fixtures = () => `
<div class="tb-page">
  <div class="tb-page__head">
    <div>
      <div class="tb-row" style="gap:var(--d-space-sm)">
        <h1>Fixtures &amp; Matchday</h1>${badge("mint", "Live")}
      </div>
      <p>Schedule matches between your squads and record results as they happen.</p>
    </div>
    <div class="tb-dash-toolbar">
      <span class="tb-dash-select">${icon("Repeat")}Current season</span>
      <button class="tb-btn tb-btn--primary tb-btn--md">${icon("Plus")}Add Fixture</button>
    </div>
  </div>

  <section class="tb-kpis">
    ${kpi("Upcoming Fixtures", "7", "Next: First XI vs River Plate Academy", "sports_cricket")}
    ${kpi("Matches Played", "12", "of 19 fixtures recorded", "fact_check")}
    ${kpi("Squads", "6", "Teams available to schedule", "groups")}
  </section>

  <div class="tb-card">
    <div class="tb-cardhead">
      <div>
        <div class="tb-row" style="gap:var(--d-space-xs)">
          <h2>Fixtures</h2>${badge("slate", "19 recorded")}
        </div>
        <p class="tb-dash-caption">Match schedule and roster status</p>
      </div>
    </div>
    <div class="tb-stack" style="gap:var(--d-space-sm)">
      ${[
        ["Sat", 12, "Dec", "10:30", "12 Dec 2026, 10:30", "First XI", "River Plate Academy", "Result not recorded", "scheduled", "slate"],
        ["Sat", 5, "Dec", "10:30", "5 Dec 2026, 10:30", "U-18 Premier", "Austin CC", "184 – 162 · Won by 22 runs", "completed", "mint"],
        ["Sat", 28, "Nov", "09:00", "28 Nov 2026, 09:00", "U-16 Colts", "Lagos Lions", "141 – 145 · Lost by 4 wickets", "completed", "mint"],
      ]
        .map(
          ([dow, day, mon, time, when, home, away, score, st, tone]) => `
      <div class="tb-dash-row">
        <div class="tb-dash-row__main">
          ${datePill(dow, day, mon)}
          <div class="tb-dash-row__body">
            <div class="tb-dash-row__meta"><span>${time}</span><span>•</span><span>${when}</span></div>
            <p class="tb-dash-row__title">${home} <span>vs</span> ${away}</p>
            <p class="tb-dash-row__sub">${icon("Table2", 16)}${score}</p>
          </div>
        </div>
        <div class="tb-dash-row__side">
          ${badge(tone, st)}
          <button class="tb-btn tb-btn--secondary tb-btn--sm">Update</button>
        </div>
      </div>`,
        )
        .join("")}
    </div>
  </div>
</div>`;

const payments = () => `
<div class="tb-page">
  <div class="tb-page__head">
    <div>
      <div class="tb-row" style="gap:var(--d-space-sm)">
        <h1>Payments &amp; Club Finance</h1>${badge("mint", "Audit Trail")}
      </div>
      <p>Manage club income, track athlete contributions, and audit treasury operations for this club.</p>
    </div>
    <div class="tb-dash-toolbar">
      <span class="tb-dash-select">${icon("Medal")}Current season</span>
      <button class="tb-btn tb-btn--secondary tb-btn--md">${icon("PlusCircle", 18)}Record Transaction</button>
      <button class="tb-btn tb-btn--primary tb-btn--md">${icon("Send")}Payment Request</button>
    </div>
  </div>

  <section class="tb-kpis">
    ${kpi("Total Income", "£35,600.00", "Verified manual payments received", "trending_up")}
    ${kpi(
      "Outstanding",
      "£4,850.00",
      "4 overdue invoices",
      "outbox",
      "background:var(--d-error-container);color:var(--d-error)",
    )}
    ${kpi("Invoices", "24", "18 payments recorded", "receipt_long")}
  </section>

  <div class="tb-card">
    <div class="tb-cardhead">
      <div><h2>Collections</h2><p class="tb-dash-caption">Billed vs collected across this club</p></div>
      ${badge("slate", "£40,450.00 billed")}
    </div>
    <div class="tb-stack" style="gap:var(--d-space-sm)">
      <div class="tb-dash-meter">
        <div class="tb-dash-meter__fill" style="width:88%"></div>
        <div class="tb-dash-meter__rest" style="width:12%"></div>
      </div>
      <div class="tb-row" style="justify-content:space-between">
        <span class="tb-stat__sub" style="color:var(--d-secondary);font-weight:700">Collected: £35,600.00 (88%)</span>
        <span class="tb-stat__sub" style="color:var(--d-error);font-weight:700">Outstanding: £4,850.00 (12%)</span>
      </div>
    </div>
  </div>

  <div class="tb-card">
    <div class="tb-cardhead">
      <div><h2>Invoices</h2><p class="tb-dash-caption">Every invoice raised in this club</p></div>
      ${badge("slate", "24 total")}
    </div>
    <ul class="tb-list">
      ${[
        ["INV-2026-0041", "Marcus Chen", "£650.00", "Paid £650.00 · due 1 Dec 2026", "paid", "mint"],
        ["INV-2026-0042", "Sara Jenkins", "£350.00", "Paid £0.00 · due 15 Dec 2026", "issued", "slate"],
        ["INV-2026-0039", "Priya Raman", "£1,200.00", "Paid £400.00 · due 20 Nov 2026", "overdue", "danger"],
      ]
        .map(
          ([num, who, amt, sub, st, tone]) => `
      <li class="tb-dash-row">
        <div class="tb-dash-row__main">
          <div class="tb-dash-row__body">
            <div class="tb-dash-row__meta"><span>${num}</span><span>•</span><span>${who}</span></div>
            <p class="tb-dash-row__title">${amt}</p>
            <p class="tb-dash-row__sub">${sub}</p>
          </div>
        </div>
        <div class="tb-dash-row__side">${badge(tone, st)}</div>
      </li>`,
        )
        .join("")}
    </ul>
  </div>
</div>`;

const reports = () => `
<div class="tb-page">
  <div class="tb-page__head">
    <div>
      <div class="tb-row" style="gap:var(--d-space-sm)">
        <h1>Reports &amp; Analytics</h1>${badge("mint", "Live Sync")}
      </div>
      <p>Understand club performance, track operations, and make data-backed decisions for ${club.name}.</p>
    </div>
    <div class="tb-dash-toolbar">
      <span class="tb-dash-select">${icon("Trophy")}Current season</span>
      <span class="tb-dash-select">${icon("CalendarDays")}1 Dec – 7 Dec 2026</span>
    </div>
  </div>

  <section class="tb-kpis">
    ${kpi("Total Members", "412", "348 active · 42 pending", "groups")}
    ${kpi("Active Rate", "84%", "Share of memberships currently active", "fact_check")}
    ${kpi("Teams", "6", "9 upcoming fixtures", "sports")}
    ${kpi("Pending Applications", "3", "Awaiting a club decision", "how_to_reg")}
  </section>

  <div class="tb-split">
    <div class="tb-stack">
      <div class="tb-card">
        <div class="tb-cardhead">
          <div><h2>Membership Mix</h2><p class="tb-dash-caption">Status distribution across this club</p></div>
          ${badge("slate", "412 members")}
        </div>
        <div class="tb-stack" style="gap:var(--d-space-md)">
          ${[
            ["Active", 348, 84, "var(--d-secondary-fixed)"],
            ["Pending", 42, 10, "#f59e0b"],
            ["Suspended", 22, 5, "var(--d-error)"],
          ]
            .map(
              ([label, val, pct, tone]) => `
          <div class="tb-stack" style="gap:var(--d-space-xs)">
            <div class="tb-row" style="justify-content:space-between">
              <span class="tb-stat__sub" style="font-weight:700">${label}</span>
              <span class="tb-stat__sub">${val} · ${pct}%</span>
            </div>
            <div class="tb-dash-meter">
              <div class="tb-dash-meter__fill" style="width:${pct}%;background:${tone}"></div>
            </div>
          </div>`,
            )
            .join("")}
        </div>
      </div>
    </div>
    <div class="tb-stack">
      <div class="tb-card">
        <div class="tb-cardhead"><div><h2>Club Snapshot</h2><p class="tb-dash-caption">Live counts</p></div></div>
        <dl class="tb-kv">
          <dt>Active members</dt><dd>348</dd>
          <dt>Pending members</dt><dd>42</dd>
          <dt>Suspended</dt><dd>22</dd>
          <dt>Teams</dt><dd>6</dd>
          <dt>Upcoming fixtures</dt><dd>9</dd>
        </dl>
      </div>
      <div class="tb-card">
        <div class="tb-cardhead">
          <div><h2>Saved Reports</h2><p class="tb-dash-caption">Exports and scheduled reports</p></div>
          ${badge("slate", "0 saved")}
        </div>
        <div class="tb-empty">
          <p class="tb-list__title">No saved reports</p>
          <p class="tb-list__sub">Report saving and export are not enabled in this release.</p>
        </div>
      </div>
    </div>
  </div>
</div>`;

const settings = () => `
<div class="tb-page">
  <div class="tb-page__head">
    <div>
      <div class="tb-row" style="gap:var(--d-space-sm)">
        <h1>Settings &amp; Club Profile</h1>${badge("mint", "Live")}
      </div>
      <p>Live record for ${club.name}.</p>
    </div>
    <div class="tb-dash-toolbar">
      <span class="tb-dash-select">${icon("Building2")}active</span>
      <span class="tb-dash-select">${icon("CreditCard")}GBP</span>
    </div>
  </div>

  <div class="tb-tabs">
    <div class="tb-tabs__list">
      <button class="tb-tabs__tab tb-tabs__tab--active">Club Profile</button>
      <button class="tb-tabs__tab">Roles</button>
      <button class="tb-tabs__tab">Integrations</button>
      <button class="tb-tabs__tab">Security</button>
    </div>
    <div class="tb-tabs__panel">
      <div class="tb-card">
        <div class="tb-cardhead"><h2>Club profile</h2>${badge("slate", "active")}</div>
        <dl class="tb-kv">
          <dt>Official name</dt><dd>${club.name}</dd>
          <dt>Short code</dt><dd>APX</dd>
          <dt>Legal name</dt><dd>Apex Athletic Club Ltd</dd>
          <dt>Headquarters</dt><dd>Austin, Texas, United States</dd>
          <dt>Contact</dt><dd>admin@apexcricket.org · +1 512 555 0100</dd>
          <dt>Portal URL</dt><dd>apex-athletic.teambaze.app</dd>
          <dt>Currency</dt><dd>GBP</dd>
          <dt>Time zone</dt><dd>Europe/London</dd>
          <dt>Last updated</dt><dd>6 Dec 2026</dd>
        </dl>
      </div>
    </div>
  </div>
</div>`;

const website = () => `
<div class="tb-page">
  <div class="tb-page__head">
    <div>
      <div class="tb-row" style="gap:var(--d-space-sm)">
        <h1>Club Website Builder</h1>${badge("mint", "LIVE")}
      </div>
      <p>Build your public club site from structured blocks. Nothing is visible to the public until you publish.</p>
    </div>
    <div class="tb-dash-toolbar">
      <span class="tb-dash-select">${icon("RefreshCw")}Sync: Active</span>
      <button class="tb-btn tb-btn--secondary tb-btn--md">${icon("Plus", 18)}Add Page</button>
      <button class="tb-btn tb-btn--primary tb-btn--md">${icon("Rocket")}Republish Site</button>
    </div>
  </div>

  <div class="tb-split">
    <div class="tb-stack">
      <div class="tb-card">
        <div class="tb-cardhead">
          <div><h2>Publication</h2><p class="tb-dash-caption">What the public can see right now</p></div>
          ${badge("mint", "published")}
        </div>
        <p class="tb-auth__help">3 of 3 pages published. Live at <a class="tb-link" href="#">/apex-athletic</a>.</p>
      </div>
      <div class="tb-card">
        <div class="tb-cardhead">
          <div><h2>Site Content &amp; Media</h2><p class="tb-dash-caption">Pages and the blocks that build them</p></div>
          ${badge("slate", "3 total")}
        </div>
        <ul class="tb-list">
          ${[
            ["Home", "/home", 5, true],
            ["About us", "/about", 3, true],
            ["Contact", "/contact", 2, false],
          ]
            .map(
              ([title, slug, blocks, pub]) => `
          <li class="tb-dash-row">
            <div class="tb-dash-row__main">
              <span class="tb-dash-kpiicon">${icon("FileText")}</span>
              <div class="tb-dash-row__body">
                <p class="tb-dash-row__title">${title}</p>
                <p class="tb-dash-row__sub">${slug} · ${blocks} blocks</p>
              </div>
            </div>
            <div class="tb-dash-row__side">
              ${badge(pub ? "mint" : "slate", pub ? "published" : "draft")}
              <button class="tb-btn tb-btn--secondary tb-btn--sm">Edit</button>
            </div>
          </li>`,
            )
            .join("")}
        </ul>
      </div>
    </div>
    <div class="tb-stack">
      <div class="tb-card">
        <div class="tb-cardhead">
          <div><h2>Public Live Preview</h2><p class="tb-dash-caption">Opens the published site</p></div>
        </div>
        <div class="tb-web-preview">
          <div class="tb-web-preview__bar">
            <span class="tb-web-preview__dot"></span>
            <span class="tb-web-preview__dot"></span>
            <span class="tb-web-preview__dot"></span>
            <span class="tb-web-preview__url">/apex-athletic</span>
          </div>
          <div class="tb-web-preview__body">
            ${icon("Globe")}
            <p class="tb-dash-caption">Your club site is published and reachable at this address.</p>
            <a class="tb-btn tb-btn--secondary tb-btn--sm" href="#">Open live site</a>
          </div>
        </div>
      </div>
      <div class="tb-card">
        <div class="tb-cardhead">
          <div><h2>Theme &amp; Design</h2><p class="tb-dash-caption">Branding applied to the public site</p></div>
        </div>
        <dl class="tb-kv">
          <dt>Club</dt><dd>apex-athletic</dd>
          <dt>Pages</dt><dd>3</dd>
          <dt>Published</dt><dd>2</dd>
        </dl>
      </div>
    </div>
  </div>
</div>`;

/* ------------------------------------------------------------------ page */

const screens = [
  ["Overview", "Overview", overview()],
  ["Members", "Members", members()],
  ["Teams & Squads", "Teams & Squads", teams()],
  ["Calendar & Training", "Calendar & Training", calendar()],
  ["Fixtures & Matchday", "Fixtures & Matchday", fixtures()],
  ["Payments & Finance", "Payments & Finance", payments()],
  ["Reports & Analytics", "Reports & Analytics", reports()],
  ["Settings", "Settings", settings()],
  ["Website Builder", "Website Builder", website()],
];

const out = process.argv[2] ?? resolve(web, "preview.html");
const outDir = dirname(out);

const head = (title) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${title}</title>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap" />
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200&display=block" />
<style>
${css}
body { margin: 0; }
.pv-label { padding: .5rem 1rem; background: #1e2a44; color: #29d9b2; font: 700 12px/1.4 Inter, sans-serif; letter-spacing: .08em; text-transform: uppercase; }
</style>
</head>
<body>`;

// One file per screen: a single combined document is large enough that some
// preview surfaces refuse to paint it.
screens.forEach(([label, title, body], i) => {
  const file = resolve(outDir, `club-admin-${i + 1}-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.html`);
  writeFileSync(
    file,
    `${head(`TeamBaze — ${label}`)}
<div class="pv-label">${i + 1}. ${label}</div>
${shell(title, body)}
</body>
</html>`,
  );
  console.log(`wrote ${file}`);
});

const index = `${head("TeamBaze — Club Admin screens")}
<div class="pv-label">Club Admin — all screens</div>
<ul style="font: 600 14px/2 Inter, sans-serif; padding: 1rem 2rem;">
${screens
  .map(
    ([label], i) =>
      `<li><a href="club-admin-${i + 1}-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.html">${i + 1}. ${label}</a></li>`,
  )
  .join("")}
</ul>
</body>
</html>`;
writeFileSync(out, index);
console.log(`wrote ${out}`);
