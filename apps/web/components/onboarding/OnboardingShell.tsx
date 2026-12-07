import * as React from "react";
import { Building2, ClipboardCheck, Users, UsersRound } from "lucide-react";

const STEPS = [
  { id: "identity", label: "Club Identity", href: "/welcome/club", icon: Building2 },
  { id: "rosters", label: "Disciplines & Rosters", href: "/welcome/club/rosters", icon: UsersRound },
  { id: "staff", label: "Staff & Access", href: "/welcome/club/staff", icon: Users },
  { id: "review", label: "Review & Launch", href: "/welcome/club/review", icon: ClipboardCheck },
];

/* Shared onboarding chrome: top bar (brand, setup pill, step indicator,
 * signed-in user, support), centred main, compliance footer.
 * Steps link to the demo club-setup pages under /welcome/club*.
 * Pass the real signed-in user label from the server page. */
export function OnboardingShell({
  children,
  step,
  userLabel,
}: {
  children: React.ReactNode;
  step?: string;
  userLabel?: string;
}) {
  return (
    <div className="tb-onb">
      <header className="tb-onb__top">
        <div className="tb-onb__topin">
          <a className="tb-onb__brand" href="/" aria-label="TeamBaze home">
            <span className="tb-mark" aria-hidden="true">
              TB
            </span>
            <span>
              <strong>TeamBaze</strong>
              <small className="tb-onb__pill">Athletic HQ Setup</small>
            </span>
          </a>
          <ol className="tb-onb__steps" aria-label="Setup progress">
            {STEPS.map((s, i) => (
              <li key={s.id}>
                {i > 0 && (
                  <span className="tb-onb__sep" aria-hidden="true">
                    /
                  </span>
                )}
                <a href={s.href} aria-current={step === s.id ? "step" : undefined}>
                  <s.icon size={16} aria-hidden="true" />
                  {s.label}
                </a>
              </li>
            ))}
          </ol>
          <div className="tb-onb__usermeta">
            <span className="tb-onb__signed">
              {userLabel ? `Signed in as ${userLabel}` : "TeamBaze setup"}
              <form action="/api/auth/signout" method="post" style={{ display: "inline" }}>
                <button type="submit" className="tb-linkbtn">Log out</button>
              </form>
            </span>
            <a className="tb-onb__help" href="/entry-points">
              Help &amp; Support
            </a>
            <span className="tb-onb__avatar" aria-hidden="true">
              A
            </span>
          </div>
        </div>
      </header>
      <main className="tb-onb__main">
        <div className="tb-onb__glow" aria-hidden="true" />
        <div className="tb-onb__wrap">{children}</div>
      </main>
      <footer className="tb-onb__foot">
        <ul>
          <li>256-Bit TLS Encryption</li>
          <li>SOC 2 Type II Certified</li>
          <li>GDPR Compliant</li>
        </ul>
        <p>
          Need assistance? <a href="/entry-points">Contact Sports Desk</a>
        </p>
      </footer>
    </div>
  );
}
