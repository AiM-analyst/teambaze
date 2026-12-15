/* TeamBaze public landing page. */

import { BrandLogo } from "../components/brand/BrandLogo";
import { LandingNav } from "../components/landing/LandingNav";
import {
  ArrowRight, Building2, CalendarDays, ChevronRight, CircleDollarSign, Flag,
  Globe2, ShieldCheck, Trophy, UserRound, UsersRound,
} from "lucide-react";

type Icon = typeof ArrowRight;
type Feature = { icon: Icon; title: string; body: string };

const FEATURES: Feature[] = [
  {
    icon: Building2,
    title: "Organisation Management",
    body: "Set up clubs, academies and leagues, assign roles and manage access.",
  },
  {
    icon: UsersRound,
    title: "Member Management",
    body: "Registrations, memberships, roles and contact records in one place. Import a CSV or invite members directly — no more master spreadsheet.",
  },
  {
    icon: Trophy,
    title: "Match Day Operations",
    body: "Teams, fixtures, availability and results. Everything the committee needs on match day, without chasing replies in a group chat.",
  },
  {
    icon: CalendarDays,
    title: "Seasons & Scheduling",
    body: "Plan seasons and training, then give each squad a clear view of what comes next.",
  },
  {
    icon: Globe2,
    title: "Club Websites",
    body: "Publish branded pages, news, fixtures and results from the same workspace.",
  },
  {
    icon: CircleDollarSign,
    title: "Finance & Payments",
    body: "Invoices, subscriptions and manual payments. Every transaction is recorded, reconciled to the club and audited.",
  },
];

type Role = { icon: Icon; title: string; body: string };

const ROLES: Role[] = [
  {
    icon: Trophy,
    title: "Leagues & Associations",
    body: "Connect competitions, participating clubs and seasons in one workspace.",
  },
  {
    icon: Building2,
    title: "Clubs & Academies",
    body: "Full control of members, teams, finances and your club's public site.",
  },
  {
    icon: Flag,
    title: "Teams & Coaches",
    body: "Squad selection, availability and match-day line-ups in one view.",
  },
  {
    icon: UserRound,
    title: "Athletes & Families",
    body: "Check availability, follow fixtures, settle subscriptions and keep up with club updates.",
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
                <ShieldCheck />
                <span>Sports operations, connected</span>
              </p>

              <h1 className="tb-hero__title" id="tb-hero-title">
                Everything Behind the Game.
              </h1>

              <p className="tb-hero__sub">
                The operating platform for sports organisations. Manage your people, competitions,
                club operations and communities in one place.
              </p>

              <div className="tb-hero__ctas">
                <a className="tb-btn tb-btn--primary tb-btn--lg" href="/sign-up">
                  <span className="tb-btn__label">Get Started</span>
                </a>
                <a className="tb-btn tb-btn--outline tb-btn--lg" href="#platform">
                  <span className="tb-btn__label">Explore the platform</span>
                </a>
              </div>

            </div>

            <figure className="tb-hero__visual tb-hero__art">
              {/* eslint-disable-next-line @next/next/no-img-element -- existing product artwork */}
              <img src="/team-baze-stadium.jpg" alt="" width={1672} height={941} fetchPriority="high" />
            </figure>
          </div>
        </section>

        {/* ---- social proof ---- */}
        <section className="tb-proof" aria-label="Clubs TeamBaze is built for">
          <p className="tb-proof__label">Built for clubs at every level</p>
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
            <h2 id="tb-platform-title">Your sports operations, connected</h2>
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
                  <ArrowRight />
                </a>
              </li>
            ))}
          </ul>
        </section>

        <section className="tb-section tb-landing-sports" id="sports" aria-labelledby="tb-sports-title">
          <div className="tb-section__head">
            <h2 id="tb-sports-title">Built for every sport</h2>
            <p className="tb-section__sub">Manage squads, seasons and matchdays around the way your sport plays.</p>
          </div>
          <ul className="tb-landing-sports__list">
            <li><strong>Football</strong><span>Squads, availability and fixture schedules</span></li>
            <li><strong>Basketball</strong><span>Team rosters, training and game results</span></li>
            <li><strong>Cricket</strong><span>Starting XIs, scorecards and player statistics</span></li>
          </ul>
        </section>

        {/* ---- roles ---- */}
        <section className="tb-section" id="roles" aria-labelledby="tb-roles-title">
          <div className="tb-section__head">
            <p className="tb-eyebrow">Built for every role</p>
            <h2 id="tb-roles-title">Built for every sports organisation</h2>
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
                  <ChevronRight />
                </a>
              </li>
            ))}
          </ul>
        </section>

        <section className="tb-section tb-workspace-showcase" aria-labelledby="tb-workspace-title">
          <div className="tb-workspace-showcase__copy">
            <p className="tb-eyebrow">The TeamBaze workspace</p>
            <h2 id="tb-workspace-title">See what needs your attention</h2>
            <p>Bring upcoming fixtures, member activity, team availability and club finances into one view.</p>
            <a className="tb-btn tb-btn--primary" href="/sign-up">Get Started <ArrowRight size={16} aria-hidden /></a>
          </div>
          <figure>
            {/* eslint-disable-next-line @next/next/no-img-element -- exported TeamBaze design preview */}
            <img src="/team-baze-workspace-preview.png" alt="TeamBaze design preview showing the club dashboard, upcoming fixtures and team availability" width={1250} height={1600} loading="lazy" />
          </figure>
        </section>

        {/* ---- closing CTA ---- */}
        <section className="tb-cta-wrap" aria-labelledby="tb-cta-title">
          <div className="tb-cta">
            <div className="tb-cta__glow" aria-hidden="true" />
            <div className="tb-cta__inner">
              <h2 id="tb-cta-title">Your organisation. Every team. One platform.</h2>
              <p>
                Set up your club in minutes. No spreadsheets, no chasing payments, no lost
                registrations.
              </p>
              <div className="tb-cta__actions">
                <a className="tb-btn tb-btn--primary tb-btn--lg" href="/sign-up">
                  <span className="tb-btn__label">Get Started</span>
                </a>
                <a className="tb-btn tb-btn--ghost tb-btn--lg" href="/welcome/join">
                  <span className="tb-btn__label">Join a club</span>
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
              <BrandLogo className="tb-footer__logo" />
            </p>
            <p className="tb-footer__tagline">
              The operating platform for sports organisations. Everything Behind the Game.
            </p>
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
