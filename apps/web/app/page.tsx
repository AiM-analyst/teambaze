/* Landing page — rebuilt from the supplied design via the teambaze-ui skill.
 * Marketing copy is verbatim from the supplied source. League references are
 * marketing copy only: league management is out of MVP scope (no league
 * backend, routes, or claims). No external images, icon fonts, or CDN
 * scripts — glows, montage, and icons are pure CSS/inline SVG. */

import type { ComponentType } from "react";
import { LandingNav } from "../components/landing/LandingNav";
import {
  BasketballIcon,
  CheckIcon,
  ChevronIcon,
  CommsIcon,
  CricketIcon,
  FixtureIcon,
  LeagueIcon,
  OrgIcon,
  PayIcon,
  PhoneIcon,
  PlayIcon,
  SheetIcon,
  ShieldIcon,
  SoccerIcon,
  SyncIcon,
  TeamIcon,
} from "../components/landing/LandingIcons";

type Icon = ComponentType<{ className?: string }>;

type Feature = { icon: Icon; title: string; body: string; foot: string; status: string };

const FEATURES: Feature[] = [
  {
    icon: OrgIcon,
    title: "Organisation & Club Management",
    body: "Multi-tiered hierarchy controls for executive directors, administrative staff, pitch booking coordinators, and safeguarding officers.",
    foot: "Granular RBAC Security",
    status: "Configured",
  },
  {
    icon: TeamIcon,
    title: "Team & Athlete Management",
    body: "Digital ID verified player cards, age-eligibility validation, emergency medical contacts, and automated match attendance.",
    foot: "Digital ID Verification",
    status: "100% Verified",
  },
  {
    icon: LeagueIcon,
    title: "League & Competition Management",
    body: "Automated tournament brackets, round-robin table generators, goal differential tie-breakers, and suspension loggers.",
    foot: "Instant Table Updates",
    status: "Live Standings",
  },
  {
    icon: FixtureIcon,
    title: "Fixtures, Schedules & Results",
    body: "Collision-free pitch assignment, calendar feeds that sync straight to parent phones, and official post-match report certification.",
    foot: "Calendar Sync",
    status: "Auto-Sync",
  },
  {
    icon: CommsIcon,
    title: "Communication & Community",
    body: "Urgent weather-cancellation text alerts, coach team feeds, parent chats, and a customizable public-facing club microsite.",
    foot: "Multi-Channel Alerts",
    status: "Club Broadcast Delivery",
  },
  {
    icon: PayIcon,
    title: "Payments & Financial Admin",
    body: "Automated recurring registration instalments, tiered sponsorship invoices, no-show penalties, and audited donor receipts.",
    foot: "Automated Revenue",
    status: "Direct Deposits",
  },
];

type Sport = { icon: Icon; title: string; tag: string; body: string };

const SPORTS: Sport[] = [
  {
    icon: SoccerIcon,
    title: "Football (Soccer)",
    tag: "Pitch & Match Sheets",
    body: "4-2-3-1 tactical schema, squad roster limits, adaptive matchday adjustments, card calls, and suspension accrual protocols.",
  },
  {
    icon: BasketballIcon,
    title: "Basketball",
    tag: "Box Scores & Quarters",
    body: "5-on-5 live tracking, bench rotations, timeout management, quarter-specific splits, and offensive rating telemetry.",
  },
  {
    icon: CricketIcon,
    title: "Cricket & Multi-Sport",
    tag: "Innings & Run Rates",
    body: "Batting order limits, bowling figures, overs, runs, wickets, run rates, plus team ladders and rugby tournaments.",
  },
];

type Persona = { icon: Icon; title: string; body: string; checks: string[] };

const PERSONAS: Persona[] = [
  {
    icon: LeagueIcon,
    title: "Leagues & Associations",
    body: "Statisticians, tournament conveners, fixture schedulers, and governing management require specialist championship architecture.",
    checks: ["Inter-club fixtures", "Sanctioning & rules"],
  },
  {
    icon: ShieldIcon,
    title: "Clubs & Academies",
    body: "Multi-sport program coordinators, HR & staff lifecycle schedulers, budget teams, sponsors, and coach allocation.",
    checks: ["Facility booking", "Recruitment & member dues"],
  },
  {
    icon: TeamIcon,
    title: "Teams & Coaches",
    body: "Lineup builders, coaches, fitness analysts, trainers, and tactical specialists need instant group messaging and shift management.",
    checks: ["Mobile match-day care", "Live team sync"],
  },
  {
    icon: OrgIcon,
    title: "Athletes & Families",
    body: "Elite athlete self-service access, club memberships, secure ID digital profiles, and real-time notifications.",
    checks: ["Personal performance stats", "Parent / Coach Guardian sync"],
  },
];

type Sideline = { icon: Icon; title: string; body: string; status: string };

const SIDELINE: Sideline[] = [
  {
    icon: PhoneIcon,
    title: "Sideline Mobile Companion",
    body: "Real-time fixtures, live stats, player changes, and instant game updates right from the coach's pocket.",
    status: "Offline-first caching enabled",
  },
  {
    icon: SheetIcon,
    title: "Matchsheet Ratification",
    body: "Referees and appointed scorers digitally sign off the day's live scores within 3 minutes of the final whistle.",
    status: "Digital referee sign-off",
  },
  {
    icon: SyncIcon,
    title: "Zero Re-Entry Sync",
    body: "Syncs across all official sideline platforms with zero data entry errors, built for the mobile-first cricket ecosystem.",
    status: "Zero data re-entry",
  },
];

const ACTIONS = ["Add New Squad", "Register Members", "Create Event", "Collect Player Dues"];

export default function LandingPage() {
  const year = new Date().getFullYear();
  return (
    <div className="tb-landing">
      <a className="tb-skip" href="#main">
        Skip to content
      </a>
      <LandingNav />

      <main id="main">
        {/* ---- dark hero + dashboard preview ---- */}
        <section className="tb-hero-dark" aria-labelledby="tb-hero-title">
          <div className="tb-glow tb-glow--a" aria-hidden="true" />
          <div className="tb-glow tb-glow--b" aria-hidden="true" />
          <div className="tb-heroinner">
            <p className="tb-pill">The Operating Platform for Sports Organisations</p>
            <h1 className="tb-hero__title" id="tb-hero-title">
              Everything Behind the{" "}
              <span className="tb-accent">
                Game.
                <svg aria-hidden="true" viewBox="0 0 100 20" preserveAspectRatio="none">
                  <path d="M0 15 Q50 0 100 15" fill="none" stroke="currentColor" strokeWidth="4" />
                </svg>
              </span>
            </h1>
            <p className="tb-hero__sub">
              The all-in-one operating platform for leagues, clubs, academies, and multi-sport
              federations to manage operations, rosters, fixtures, and revenue.
            </p>
            <div className="tb-hero__ctas">
              <a className="tb-btn tb-btn--lg tb-btn--primary" href="/entry-points">
                <span className="tb-btn__label">Get Started Free</span>
                <span className="tb-btn__arrow" aria-hidden="true">
                  →
                </span>
              </a>
              <a className="tb-btn tb-btn--lg tb-btn--hero-ghost" href="#matrix">
                <PlayIcon />
                <span className="tb-btn__label">Explore the Platform</span>
              </a>
            </div>
            <p className="tb-trust">
              <span aria-hidden="true">✓</span> Built for multi-sport scalability
            </p>

            <div
              className="tb-mock"
              role="img"
              aria-label="Preview of the TeamBaze organisation dashboard: KPIs, fixtures, and operations actions"
            >
              <div className="tb-mock__chrome">
                <span className="tb-dots" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
                <span className="tb-mock__url">app.teambaze.com/dashboard/organization</span>
                <span className="tb-live">Live telemetry</span>
              </div>
              <div className="tb-mock__grid">
                <div className="tb-mock__side" aria-hidden="true">
                  <p className="tb-mock__logo">
                    <span>TB</span> TeamBaze
                  </p>
                  <ul>
                    <li className="tb-mock__navlink tb-mock__navlink--active">Dashboard</li>
                    <li className="tb-mock__navlink">Teams &amp; Rosters</li>
                    <li className="tb-mock__navlink">Fixtures &amp; Slates</li>
                    <li className="tb-mock__navlink">Competitions</li>
                    <li className="tb-mock__navlink">Dues &amp; Payments</li>
                    <li className="tb-mock__navlink">Analytics</li>
                  </ul>
                  <p className="tb-mock__org">Org: Riverside Metros</p>
                </div>
                <div className="tb-mock__main">
                  <div className="tb-mock__greet">
                    <div>
                      <p className="tb-mock__hello">Welcome back, Coach Ahmed</p>
                      <p className="tb-mock__sub">
                        Real-time operations telemetry across all 14 active squads.
                      </p>
                    </div>
                    <div className="tb-switcher" aria-hidden="true">
                      <span className="tb-switcher--active">Football</span>
                      <span>Basketball</span>
                      <span>Cricket</span>
                    </div>
                  </div>
                  <div className="tb-kpis3">
                    <div className="tb-kpi">
                      <span className="tb-kpi__icon" aria-hidden="true">
                        <TeamIcon />
                      </span>
                      <p>Total Members</p>
                      <strong>2,540</strong>
                      <span>↑ 12%</span>
                    </div>
                    <div className="tb-kpi">
                      <span className="tb-kpi__icon" aria-hidden="true">
                        <PayIcon />
                      </span>
                      <p>Revenue This Month</p>
                      <strong>$12,480</strong>
                      <span>↑ 18%</span>
                    </div>
                    <div className="tb-kpi">
                      <span className="tb-kpi__icon" aria-hidden="true">
                        <ShieldIcon />
                      </span>
                      <p>Active Teams</p>
                      <strong>14</strong>
                      <span>✓ Ready</span>
                    </div>
                  </div>
                  <div className="tb-mock__row">
                    <div className="tb-fixtures">
                      <p className="tb-mock__h">Upcoming Match Fixtures</p>
                      <div className="tb-fixture">
                        <div>
                          <strong>Riverside FC vs City United</strong>
                          <span>Sat, 2 Nov • 3:00 PM • Pitch A</span>
                        </div>
                        <em>Home</em>
                      </div>
                      <div className="tb-fixture">
                        <div>
                          <strong>TeamBaze Academy vs Elite FC</strong>
                          <span>Sun, 3 Nov • 5:00 PM • Metro Arena</span>
                        </div>
                        <em>Away</em>
                      </div>
                    </div>
                    <div className="tb-actions">
                      <p className="tb-mock__h">Operations Actions</p>
                      <ul>
                        {ACTIONS.map((a) => (
                          <li key={a}>
                            <span>{a}</span>
                            <ChevronIcon />
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ---- operations matrix ---- */}
        <section className="tb-section" id="matrix" aria-labelledby="tb-matrix-title">
          <p className="tb-eyebrow">Complete Operations Matrix</p>
          <h2 id="tb-matrix-title">One connected system for every layer of your sports operation.</h2>
          <p className="tb-section__sub">
            Say goodbye to disjointed spreadsheets, chaotic parent messaging threads, and
            fragmented checkout systems. TeamBaze unifies your entire sports administration into a
            single real-time truth.
          </p>
          <ul className="tb-cards6">
            {FEATURES.map((f) => (
              <li key={f.title} className="tb-feat">
                <span className="tb-feat__icon" aria-hidden="true">
                  <f.icon />
                </span>
                <h3>{f.title}</h3>
                <p>{f.body}</p>
                <p className="tb-feat__foot">
                  <span>{f.foot}</span>
                  <strong>{f.status}</strong>
                </p>
              </li>
            ))}
          </ul>
        </section>

        {/* ---- sport-specific architecture ---- */}
        <section
          className="tb-section tb-section--tint tb-section--center"
          id="sports"
          aria-labelledby="tb-sports-title"
        >
          <p className="tb-eyebrow">Deep Sport-Specific Architecture</p>
          <h2 id="tb-sports-title">
            Adapts to the nuances of every game. Not just relabelled tables.
          </h2>
          <p className="tb-section__sub">
            Whether you manage a 5-a-side pitch facility, full-court basketball rotations, or
            multi-innings cricket scorecards, TeamBaze natively supports the rules and metrics of
            your game.
          </p>
          <div className="tb-split-sport">
            <div className="tb-montage" role="img" aria-label="Sports collage: football, basketball, and cricket sanctioned rulesets">
              <div className="tb-montage__panel tb-montage__panel--a">
                <SoccerIcon />
                <span>Football</span>
              </div>
              <div className="tb-montage__panel tb-montage__panel--b">
                <BasketballIcon />
                <span>Basketball</span>
              </div>
              <div className="tb-montage__panel tb-montage__panel--c">
                <CricketIcon />
                <span>Cricket</span>
              </div>
              <p>
                <strong>Sanctioned Rulesets</strong>
                <span>FIFA, FIBA, ICC, World Rugby compliant models</span>
              </p>
            </div>
            <ul className="tb-specs">
              {SPORTS.map((s) => (
                <li key={s.title} className="tb-spec">
                  <p className="tb-spec__head">
                    <span className="tb-spec__icon" aria-hidden="true">
                      <s.icon />
                    </span>
                    <strong>{s.title}</strong>
                    <em>{s.tag}</em>
                  </p>
                  <p>{s.body}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ---- stakeholder portals ---- */}
        <section className="tb-section" id="audiences" aria-labelledby="tb-aud-title">
          <p className="tb-eyebrow tb-eyebrow--peri">Tailored Stakeholder Portals</p>
          <h2 id="tb-aud-title">Engineered for every tier of the sporting pyramid.</h2>
          <p className="tb-section__sub">
            Different stakeholders have vastly different demands. TeamBaze delivers laser-focused
            workflows built specifically for each role in your ecosystem.
          </p>
          <ul className="tb-personas">
            {PERSONAS.map((a) => (
              <li key={a.title} className="tb-persona">
                <span className="tb-persona__icon" aria-hidden="true">
                  <a.icon />
                </span>
                <h3>{a.title}</h3>
                <p>{a.body}</p>
                <ul className="tb-checks">
                  {a.checks.map((c) => (
                    <li key={c}>
                      <CheckIcon />
                      <span>{c}</span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </section>

        {/* ---- sideline readiness ---- */}
        <section className="tb-dark" aria-labelledby="tb-side-title">
          <div className="tb-glow tb-glow--c" aria-hidden="true" />
          <p className="tb-pill">Uncompromised Sideline Readiness</p>
          <h2 id="tb-side-title">The Next Generation Sports Management Interface</h2>
          <p className="tb-dark__sub">
            Built for high-tempo match conditions where critical decisions happen on touchlines and
            results are tallied instantly.
          </p>
          <ul className="tb-show3">
            {SIDELINE.map((s) => (
              <li key={s.title} className="tb-show">
                <span className="tb-show__icon" aria-hidden="true">
                  <s.icon />
                </span>
                <h3>{s.title}</h3>
                <p>{s.body}</p>
                <p className="tb-show__status">{s.status}</p>
              </li>
            ))}
          </ul>
        </section>

        {/* ---- final CTA ---- */}
        <section className="tb-closing-wrap" aria-labelledby="tb-closing-title">
          <div className="tb-closing-banner">
            <p className="tb-mark tb-mark--lg" aria-hidden="true">
              TB
            </p>
            <h2 id="tb-closing-title">Your organisation. Every team. One platform.</h2>
            <p>
              Join hundreds of leagues, clubs, and sports academies operating at their highest
              level. Start your free trial today or request a tailored executive demonstration.
            </p>
            <div className="tb-hero__ctas tb-closing__ctas">
              <a className="tb-btn tb-btn--lg tb-btn--primary" href="/entry-points">
                <span className="tb-btn__label">Get Started Free</span>
                <span className="tb-btn__arrow" aria-hidden="true">
                  →
                </span>
              </a>
              {/* No demo-request route exists yet: route via the entry hub, which links the demo workspace. */}
              <a className="tb-btn tb-btn--lg tb-btn--hero-ghost" href="/entry-points">
                <span className="tb-btn__label">Schedule an Executive Demo</span>
              </a>
            </div>
            <p className="tb-trust">
              <span aria-hidden="true">✓</span> Built for multi-sport scalability
            </p>
          </div>
        </section>
      </main>

      <footer className="tb-footer" id="resources">
        <div className="tb-footer__grid">
          <div>
            <p className="tb-footer__brand">
              <span className="tb-mark" aria-hidden="true">
                TB
              </span>{" "}
              TeamBaze
            </p>
            <p>The operating system for sports organisations. Everything Behind the Game.</p>
          </div>
          <nav aria-label="Product">
            <h3>Product</h3>
            <ul>
              <li>
                <a href="/overview">Organisation Management</a>
              </li>
              <li>
                <a href="/fixtures">Fixtures &amp; Competitions</a>
              </li>
              <li>
                <a href="/teams">Team Rosters</a>
              </li>
              <li>
                <a href="/members">Player Registration</a>
              </li>
              <li>
                <a href="/payments">Payments</a>
              </li>
            </ul>
          </nav>
          <nav aria-label="Solutions">
            <h3>Solutions</h3>
            <ul>
              <li>
                <a href="#audiences">Leagues &amp; Associations</a>
              </li>
              <li>
                <a href="#audiences">Clubs &amp; Academies</a>
              </li>
              <li>
                <a href="#audiences">Teams &amp; Coaches</a>
              </li>
              <li>
                <a href="#audiences">Athletes &amp; Families</a>
              </li>
            </ul>
          </nav>
          <nav aria-label="Sports">
            <h3>Sports</h3>
            <ul>
              <li>
                <a href="#sports">Football</a>
              </li>
              <li>
                <a href="#sports">Basketball</a>
              </li>
              <li>
                <a href="#sports">Cricket</a>
              </li>
              <li>
                <a href="#sports">Rugby</a>
              </li>
              <li>
                <a href="#sports">Multi-Sport</a>
              </li>
            </ul>
          </nav>
          <nav aria-label="Resources">
            <h3>Resources</h3>
            {/* No Guides/API/Support/Status routes exist yet: plain text, not links — no fake routes. */}
            <ul>
              <li>Guides</li>
              <li>API Docs</li>
              <li>Support</li>
              <li>System Status</li>
            </ul>
          </nav>
        </div>
        <div className="tb-legal">
          <p>© {year} TeamBaze Technologies Inc. All rights reserved.</p>
          <ul>
            <li>Privacy Policy</li>
            <li>Terms of Service</li>
            <li>Security &amp; Compliance</li>
          </ul>
        </div>
      </footer>
    </div>
  );
}
