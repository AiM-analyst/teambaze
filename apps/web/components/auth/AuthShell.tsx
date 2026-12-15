import { BrandLogo } from "../brand/BrandLogo";
import * as React from "react";
import { Check, Flag } from "lucide-react";

export type AuthTab = "sign-in" | "sign-up" | "recovery";

const TABS: Array<{ id: AuthTab; label: string; href: string }> = [
  { id: "sign-in", label: "Sign In", href: "/sign-in" },
  { id: "sign-up", label: "Register", href: "/sign-up" },
  { id: "recovery", label: "Recovery", href: "/forgot-password" },
];

/* Shared auth chrome: top bar (brand, tab pill, trust, support),
 * split form/stage layout, compliance footer. No auth logic. */
export function AuthShell({
  active,
  children,
  stage,
}: {
  active: AuthTab;
  children: React.ReactNode;
  stage?: React.ReactNode;
}) {
  return (
    <div className="tb-auth">
      <header className="tb-auth__top">
        <a className="tb-auth__brand" href="/" aria-label="TeamBaze home">
          <BrandLogo className="tb-auth__logo" />
        </a>
        <nav className="tb-auth__tabs" aria-label="Authentication">
          {TABS.map((t) => (
            <a
              key={t.id}
              href={t.href}
              aria-current={t.id === active ? "page" : undefined}
              className={t.id === active ? "tb-auth__tab--active" : undefined}
            >
              {t.label}
            </a>
          ))}
        </nav>
        <div className="tb-auth__topright">
          {/* No compliance badges until certified — neutral operational marker. */}
          <span className="tb-auth__soc">Secure sign-in</span>
        </div>
      </header>
      <main className="tb-auth__main">
        <div className="tb-auth__split">
          <div className="tb-auth__formcol">{children}</div>
          {stage && (
            <div className="tb-auth__stage">
              {stage}
            </div>
          )}
        </div>
      </main>
      <footer className="tb-auth__foot">
        <ul>
          <li><Check size={16} aria-hidden="true" /> Encrypted in transit</li>
          <li><Check size={16} aria-hidden="true" /> Privacy-respecting by design</li>
          <li><Check size={16} aria-hidden="true" /> Safeguarding-aware workflows</li>
        </ul>
        <p>© {new Date().getFullYear()} TeamBaze Technologies.</p>
      </footer>
    </div>
  );
}

export interface StageMetric {
  value: string;
  label: string;
}

/** Sports photography, supporting product copy and the TeamBaze lockup. */
export function AuthStage({
  live,
  kicker,
  title,
  body,
  metrics,
  foot,
}: {
  live: string;
  kicker: string;
  title: string;
  body: string;
  metrics: Array<StageMetric>;
  foot: string;
}) {
  return (
    <div className="tb-stage">
      <p className="tb-stage__live">
        <span className="tb-pulse" aria-hidden="true" />
        {live}
      </p>
      <div className="tb-stage__card">
        <div className="tb-stage__label">
          <Flag size={18} aria-hidden="true" />
          <p className="tb-stage__kicker">{kicker}</p>
        </div>
        <h2>{title}</h2>
        <p>{body}</p>
        <dl className="tb-stage__metrics">
          {metrics.map((m) => (
            <div key={m.label}>
              <dt>{m.label}</dt>
              <dd>{m.value}</dd>
            </div>
          ))}
        </dl>
      </div>
      <p className="tb-stage__foot">
        <strong>TeamBaze</strong> {foot}
      </p>
    </div>
  );
}
