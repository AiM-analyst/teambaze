"use client";

/* Fixed landing navigation — Stitch design.
 * Client component: mobile menu toggle only. All links are plain anchors to
 * sections that exist on the page, or to real routes (/sign-in, /sign-up). */

import { useState } from "react";
import { MenuIcon } from "./LandingIcons";

/* Only sections that exist on the page are linked — no dead anchors. */
const LINKS = [
  { label: "Platform", href: "#platform" },
  { label: "Solutions", href: "#roles" },
  { label: "Resources", href: "#resources" },
];

export function LandingNav() {
  const [open, setOpen] = useState(false);
  return (
    <header className="tb-nav">
      <div className="tb-nav__inner">
        <a className="tb-nav__brand" href="#main" aria-label="TeamBaze home">
          <span className="tb-nav__mark" aria-hidden="true">
            TB
          </span>
          <span className="tb-nav__word">TeamBaze</span>
        </a>

        <nav className="tb-nav__links" aria-label="Platform">
          <ul>
            {LINKS.map((l) => (
              <li key={l.label}>
                <a href={l.href}>{l.label}</a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="tb-nav__actions">
          <a className="tb-nav__signin" href="/sign-in">
            Sign In
          </a>
          <a className="tb-btn tb-btn--primary tb-btn--sm" href="/sign-up">
            <span className="tb-btn__label">Get Started</span>
          </a>
          <button
            type="button"
            className="tb-nav__menu"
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
        <nav className="tb-nav__mobile" id="tb-mobile-menu" aria-label="Mobile">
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
