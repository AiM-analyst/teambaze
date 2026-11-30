"use client";

/* Floating pill navigation for the landing page.
 * Client component: mobile menu toggle only. All links are plain anchors. */

import { useState } from "react";
import { AccountIcon, MenuIcon } from "./LandingIcons";

const LINKS = [
  { label: "Platform", href: "#matrix" },
  { label: "Solutions", href: "#audiences" },
  { label: "Sports", href: "#sports" },
  { label: "Resources", href: "#resources" },
];

export function LandingNav() {
  const [open, setOpen] = useState(false);
  return (
    <header className="tb-pillnav">
      <div className="tb-pillnav__inner">
        <a className="tb-pillnav__brand" href="#main" aria-label="TeamBaze home">
          <span className="tb-mark" aria-hidden="true">
            TB
          </span>
          <span className="tb-pillnav__word">TeamBaze</span>
        </a>
        <nav aria-label="Platform">
          <ul className="tb-pillnav__links">
            {LINKS.map((l) => (
              <li key={l.label}>
                <a href={l.href}>{l.label}</a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="tb-pillnav__actions">
          <a className="tb-pillnav__signin" href="/sign-in">
            Sign In
          </a>
          <a className="tb-btn tb-btn--primary tb-btn--sm tb-pillnav__cta" href="/entry-points">
            <span className="tb-btn__label">Get Started</span>
            <span className="tb-btn__arrow" aria-hidden="true">
              →
            </span>
          </a>
          <a className="tb-pillnav__account" href="/sign-in" aria-label="Account — sign in">
            <AccountIcon />
          </a>
          <button
            type="button"
            className="tb-pillnav__menu"
            aria-expanded={open}
            aria-controls="tb-mobile-menu"
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpen((v) => !v)}
          >
            <MenuIcon />
          </button>
        </div>
      </div>
      {open && (
        <nav className="tb-pillnav__mobile" id="tb-mobile-menu" aria-label="Mobile">
          <ul>
            {LINKS.map((l) => (
              <li key={l.label}>
                <a href={l.href} onClick={() => setOpen(false)}>
                  {l.label}
                </a>
              </li>
            ))}
            <li>
              <a href="/sign-in" onClick={() => setOpen(false)}>
                Sign In
              </a>
            </li>
          </ul>
        </nav>
      )}
    </header>
  );
}
