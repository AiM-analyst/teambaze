"use client";

import * as React from "react";
import { Card } from "@teambaze/ui";
import { DemoForm } from "../../../components/onboarding/DemoForm";

const TYPES = [
  {
    value: "league",
    num: "01",
    badge: "Governing body",
    title: "League / Association",
    body: "Run competitions across clubs: fixtures, tables, registrations, officials, and disciplinary workflows (marketing copy only — competition backend arrives in Phase 6).",
    caps: "Multi-club governance · Season calendars · Sanctioned fixtures",
  },
  {
    value: "club",
    num: "02",
    badge: "Most popular",
    title: "Multi-Sport Club",
    body: "One home for every team, squad, and section: members, teams, fixtures, payments, and communications under a single brand.",
    caps: "Squads & sections · Membership billing · Club website",
  },
  {
    value: "academy",
    num: "03",
    badge: "Development pathway",
    title: "Sports Academy",
    body: "Coach the next generation: age-group rosters, guardians, safeguarding, fees, and term-by-term progression tracking.",
    caps: "Age-group rosters · Guardian portal · Safeguarding checks",
  },
  {
    value: "franchise",
    num: "04",
    badge: "Multi-site operator",
    title: "Franchise / Group",
    body: "Operate several venues or brands from one dashboard: shared staff, consolidated finance, and per-site autonomy (demo copy).",
    caps: "Multi-site dashboard · Consolidated finance · Site roles",
  },
] as const;

/* Radio-card group. Client state only picks a card — nothing is created;
 * Continue is an anchor to the club setup flow (demo). Picked styling comes
 * from .tb-type:has(input:checked) in onboarding.css. */
export function OrgTypePicker() {
  const [value, setValue] = React.useState<string>("club");
  const picked = TYPES.find((t) => t.value === value) ?? TYPES[1];
  return (
    <DemoForm label="Choose organisation type (demo)">
      <fieldset className="tb-onb__typegrid">
        <legend className="tb-sr-only">Organisation type</legend>
        {TYPES.map((t) => (
          <label key={t.value} className="tb-type">
            <input
              type="radio"
              name="org-type"
              value={t.value}
              checked={value === t.value}
              onChange={() => setValue(t.value)}
            />
            <Card className="tb-type__card">
              <span className="tb-type__pop">{t.badge}</span>
              <span className="tb-type__top">
                <span className="tb-type__id">
                  <span className="tb-gate__icon" aria-hidden="true">
                    {t.num}
                  </span>
                  <span className="tb-type__title">{t.title}</span>
                </span>
                <span className="tb-type__pip" aria-hidden="true" />
              </span>
              <p>{t.body}</p>
              <span className="tb-type__caps">
                <span>Typical setup</span>
                <p>{t.caps}</p>
              </span>
            </Card>
          </label>
        ))}
      </fieldset>
      <nav className="tb-onb__stepnav" aria-label="Organisation type actions">
        <a className="tb-onb__back" href="/welcome">
          ← Back to pathways
        </a>
        <a className="tb-btn tb-btn--primary tb-btn--md" href="/welcome/club">
          <span className="tb-btn__label">Continue with {picked.title}</span>
          <span className="tb-btn__arrow" aria-hidden="true">
            →
          </span>
        </a>
      </nav>
      <p className="tb-onb__auto">
        Demo only — selection is not saved; Continue opens the illustrative
        club setup flow.
      </p>
    </DemoForm>
  );
}
