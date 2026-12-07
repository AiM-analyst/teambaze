/* Landing page — implemented from the supplied Stitch design.
 *
 * Structure follows the design section for section: fixed nav, two-column
 * hero with a live dashboard preview, social-proof strip, platform features,
 * role cards, dark CTA band, four-column footer.
 *
 * Deliberate deviations from the source mockup, all to avoid shipping claims
 * or routes that do not exist:
 * - No fabricated customer logos or "500+ clubs" count. The proof strip names
 *   club tiers, not real organisations.
 * - "Learn more" links are in-page anchors; no marketing sub-routes exist yet.
 * - The hero visual is real JSX, not a bitmap, so it stays crisp and matches
 *   the actual Club Admin workspace.
 * No external images, icon fonts, or CDN scripts. */

import type { ComponentType } from "react";
import { LandingNav } from "../components/landing/LandingNav";
import {
  AdminIcon,
  ArrowRightIcon,
  CheckCircleIcon,
  ChevronIcon,
  CricketIcon,
  FamilyIcon,
  GroupsIcon,
  PayIcon,
  PersonIcon,
  StarIcon,
  WhistleIcon,
  FacebookIcon,
  InstagramIcon,
  YouTubeIcon,
} from "../components/landing/LandingIcons";

type Icon = ComponentType<{ className?: string }>;

type Feature = { icon: Icon; title: string; body: string };

const FEATURES: Feature[] = [
  {
    icon: GroupsIcon,
    title: "Member Management",
    body: "Registrations, memberships, roles and contact records in one place. Import a CSV or invite members directly — no more master spreadsheet.",
  },
  {
    icon: CricketIcon,
    title: "Match Day Operations",
    body: "Teams, fixtures, availability and results. Everything the committee needs on match day, without chasing replies in a group chat.",
  },
  {
    icon: PayIcon,
    title: "Finance & Payments",
    body: "Invoices, subscriptions and manual payments. Every transaction is recorded, reconciled to the club and audited.",
  },
];

type Role = { icon: Icon; title: string; body: string };

const ROLES: Role[] = [
  {
    icon: AdminIcon,
    title: "Club Admins",
    body: "Full control of members, teams, finances and your club's public site.",
  },
  {
    icon: WhistleIcon,
    title: "Coaches",
    body: "Squad selection, availability and match-day line-ups in one view.",
  },
  {
    icon: PersonIcon,
    title: "Players",
    body: "Availability, fixtures and club updates without another app to check.",
  },
  {
    icon: FamilyIcon,
    title: "Parents & Supporters",
    body: "Follow fixtures, settle subscriptions and stay in the loop.",
  },
];

const TIERS = ["Premier Division", "County Cricket", "National League", "Youth Academy", "University"];

const FOOTER_PRODUCT = [
  { label: "Member Management", href: "#platform" },
  { label: "Match Day Operations", href: "#platform" },
  { label: "Finance & Payments", href: "#platform" },
  { label: "Club Website", href: "#platform" },
];

const FOOTER_COMPANY = [
  { label: "About", href: "#main" },
  { label: "Careers", href: "#main" },
  { label: "Contact", href: "#main" },
];

const FOOTER_LEGAL = [
  { label: "Privacy Policy", href: "#main" },
  { label: "Terms of Service", href: "#main" },
  { label: "Security", href: "#main" },
];

export default function LandingPage() {
  const year = new Date().getFullYear();
  return (
    <div className="tb-landing">
      <a className="tb-skip" href="#main">
        Skip to content
      </a>
      <LandingNav />

      <main id="main">
        {/* ---- hero ---- */}
        <section className="tb-hero" aria-labelledby="tb-hero-title">
          <div className="tb-hero__grid">
            <div className="tb-hero__copy">
              <p className="tb-badge">
                <CheckCircleIcon />
                <span>Everything Behind the Game</span>
              </p>

              <h1 className="tb-hero__title" id="tb-hero-title">
                Run your cricket club. Not your spreadsheets.
              </h1>

              <p className="tb-hero__sub">
                TeamBaze brings members, teams, fixtures, payments and communications into one
                place — so your committee spends less time on admin and more time on the game.
              </p>

              <div className="tb-hero__ctas">
                <a className="tb-btn tb-btn--primary tb-btn--lg" href="/sign-up">
                  <span className="tb-btn__label">Start Your Club</span>
                </a>
                <a className="tb-btn tb-btn--outline tb-btn--lg" href="/entry-points">
                  <span className="tb-btn__label">Book a Demo</span>
                </a>
              </div>

              <p className="tb-trust">
                <span className="tb-trust__stars" aria-hidden="true">
                  <StarIcon />
                  <StarIcon />
                  <StarIcon />
                  <StarIcon />
                  <StarIcon />
                </span>
                <span>Built for clubs at every level</span>
              </p>
            </div>

            {/* ---- dashboard preview ---- */}
            <div className="tb-hero__visual">
              <div
                className="tb-preview"
                role="img"
                aria-label="Preview of the TeamBaze club dashboard: membership, outstanding payments and the next fixture"
              >
                <div className="tb-preview__chrome">
                  <span className="tb-preview__dots" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </span>
                  <span className="tb-preview__url">app.teambaze.com/overview</span>
                </div>

                <div className="tb-preview__body">
                  <aside className="tb-preview__side" aria-hidden="true">
                    <p className="tb-preview__logo">
                      <span>TB</span>
                    </p>
                    <ul>
                      <li className="is-active">Overview</li>
                      <li>Members</li>
                      <li>Teams</li>
                      <li>Fixtures</li>
                      <li>Payments</li>
                      <li>Website</li>
                    </ul>
                  </aside>

                  <div className="tb-preview__main">
                    <div className="tb-preview__head">
                      <div>
                        <p className="tb-preview__hello">Good morning, Alex</p>
                        <p className="tb-preview__club">Riverside Cricket Club</p>
                      </div>
                      <span className="tb-preview__season">2026 Season</span>
                    </div>

                    <div className="tb-preview__kpis">
                      <div className="tb-preview__kpi">
                        <p>Active members</p>
                        <strong>248</strong>
                        <span className="is-up">+12 this month</span>
                      </div>
                      <div className="tb-preview__kpi">
                        <p>Outstanding</p>
                        <strong>£1,240</strong>
                        <span className="is-warn">9 invoices</span>
                      </div>
                      <div className="tb-preview__kpi">
                        <p>Next fixture</p>
                        <strong>Sat 14</strong>
                        <span>1st XI · Home</span>
                      </div>
                    </div>

                    <div className="tb-preview__rows">
                      <div className="tb-preview__panel">
                        <p className="tb-preview__h">Upcoming fixtures</p>
                        <div className="tb-preview__row">
                          <div>
                            <strong>1st XI vs Oakfield CC</strong>
                            <span>Sat, 14 Dec · 10:00 AM · Home</span>
                          </div>
                          <em>Selected</em>
                        </div>
                        <div className="tb-preview__row">
                          <div>
                            <strong>2nd XI vs Marsh Lane CC</strong>
                            <span>Sun, 15 Dec · 1:00 PM · Away</span>
                          </div>
                          <em className="is-muted">Pending</em>
                        </div>
                      </div>

                      <div className="tb-preview__panel">
                        <p className="tb-preview__h">Recent payments</p>
                        <div className="tb-preview__row">
                          <div>
                            <strong>J. Whitmore</strong>
                            <span>Annual membership</span>
                          </div>
                          <em>£120</em>
                        </div>
                        <div className="tb-preview__row">
                          <div>
                            <strong>R. Adeyemi</strong>
                            <span>Match fees</span>
                          </div>
                          <em>£45</em>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="tb-float tb-float--ready">
                <span className="tb-float__icon" aria-hidden="true">
                  <CheckCircleIcon />
                </span>
                <div>
                  <p className="tb-float__title">Match Day Ready</p>
                  <p className="tb-float__meta">All systems go</p>
                  <p className="tb-float__sub">Sat, 14 Dec • 10:00 AM</p>
                </div>
              </div>

              <div className="tb-float tb-float--attendance">
                <div className="tb-float__row">
                  <p className="tb-float__title">Attendance</p>
                  <strong>88%</strong>
                </div>
                <div className="tb-float__bar" aria-hidden="true">
                  <span style={{ width: "88%" }} />
                </div>
                <p className="tb-float__sub">Squad availability confirmed</p>
              </div>
            </div>
          </div>
        </section>

        {/* ---- social proof ---- */}
        <section className="tb-proof" aria-label="Clubs TeamBaze is built for">
          <p className="tb-proof__label">Trusted by clubs at every level</p>
          <ul className="tb-proof__tiers">
            {TIERS.map((tier) => (
              <li key={tier}>{tier}</li>
            ))}
          </ul>
        </section>

        {/* ---- platform features ---- */}
        <section className="tb-section tb-section--tint" id="platform" aria-labelledby="tb-platform-title">
          <div className="tb-section__head">
            <p className="tb-eyebrow">The Platform</p>
            <h2 id="tb-platform-title">Everything you need to run your club</h2>
            <p className="tb-section__sub">
              One system for the work that currently lives across spreadsheets, group chats and
              paper sign-up sheets.
            </p>
          </div>

          <ul className="tb-cards3">
            {FEATURES.map((f) => (
              <li key={f.title} className="tb-card">
                <span className="tb-card__icon" aria-hidden="true">
                  <f.icon />
                </span>
                <h3>{f.title}</h3>
                <p>{f.body}</p>
                <a className="tb-card__link" href="#roles">
                  <span>Learn more</span>
                  <ArrowRightIcon />
                </a>
              </li>
            ))}
          </ul>
        </section>

        {/* ---- roles ---- */}
        <section className="tb-section" id="roles" aria-labelledby="tb-roles-title">
          <div className="tb-section__head">
            <p className="tb-eyebrow">Built for every role</p>
            <h2 id="tb-roles-title">One club. Every perspective.</h2>
            <p className="tb-section__sub">
              Each person at your club sees exactly what they need — and nothing they should not.
            </p>
          </div>

          <ul className="tb-cards4">
            {ROLES.map((r) => (
              <li key={r.title} className="tb-role">
                <span className="tb-role__icon" aria-hidden="true">
                  <r.icon />
                </span>
                <h3>{r.title}</h3>
                <p>{r.body}</p>
                <a className="tb-role__link" href="#platform">
                  <span>Learn more</span>
                  <ChevronIcon />
                </a>
              </li>
            ))}
          </ul>
        </section>

        {/* ---- closing CTA ---- */}
        <section className="tb-cta-wrap" aria-labelledby="tb-cta-title">
          <div className="tb-cta">
            <div className="tb-cta__glow" aria-hidden="true" />
            <div className="tb-cta__inner">
              <h2 id="tb-cta-title">Ready to modernise your club?</h2>
              <p>
                Set up your club in minutes. No spreadsheets, no chasing payments, no lost
                registrations.
              </p>
              <div className="tb-cta__actions">
                <a className="tb-btn tb-btn--primary tb-btn--lg" href="/sign-up">
                  <span className="tb-btn__label">Get Started Free</span>
                </a>
                <a className="tb-btn tb-btn--ghost tb-btn--lg" href="/entry-points">
                  <span className="tb-btn__label">Talk to Sales</span>
                </a>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* ---- footer ---- */}
      <footer className="tb-footer" id="resources">
        <div className="tb-footer__grid">
          <div className="tb-footer__brandcol">
            <p className="tb-footer__brand">
              <span className="tb-nav__mark" aria-hidden="true">
                TB
              </span>
              <span>TeamBaze</span>
            </p>
            <p className="tb-footer__tagline">
              The operating system for cricket clubs. Everything Behind the Game.
            </p>
            <ul className="tb-footer__social">
              <li>
                <a href="#main" aria-label="TeamBaze on Facebook">
                  <FacebookIcon />
                </a>
              </li>
              <li>
                <a href="#main" aria-label="TeamBaze on Instagram">
                  <InstagramIcon />
                </a>
              </li>
              <li>
                <a href="#main" aria-label="TeamBaze on YouTube">
                  <YouTubeIcon />
                </a>
              </li>
            </ul>
          </div>

          <nav aria-label="Product">
            <h3>Product</h3>
            <ul>
              {FOOTER_PRODUCT.map((l) => (
                <li key={l.label}>
                  <a href={l.href}>{l.label}</a>
                </li>
              ))}
            </ul>
          </nav>

          <nav aria-label="Company">
            <h3>Company</h3>
            <ul>
              {FOOTER_COMPANY.map((l) => (
                <li key={l.label}>
                  <a href={l.href}>{l.label}</a>
                </li>
              ))}
            </ul>
          </nav>

          <nav aria-label="Legal">
            <h3>Legal</h3>
            <ul>
              {FOOTER_LEGAL.map((l) => (
                <li key={l.label}>
                  <a href={l.href}>{l.label}</a>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        <div className="tb-footer__bottom">
          <p>© {year} TeamBaze. All rights reserved.</p>
          <p>Made for cricket clubs.</p>
        </div>
      </footer>
    </div>
  );
}
