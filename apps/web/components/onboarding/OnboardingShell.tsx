import type { ReactNode } from "react";
import { ArrowLeft, Check } from "lucide-react";
import { BrandLogo } from "../brand/BrandLogo";

const steps = [
  { id: "type", label: "Organisation", href: "/welcome/org-type" },
  { id: "identity", label: "Club details", href: "/welcome/club" },
  { id: "branding", label: "Branding", href: "/welcome/club/branding" },
  { id: "rosters", label: "Teams", href: "/welcome/club/rosters" },
  { id: "staff", label: "Staff", href: "/welcome/club/staff" },
  { id: "review", label: "Review", href: "/welcome/club/review" },
] as const;

export function OnboardingShell({ children, step, clubId, userLabel }: {
  children: ReactNode;
  step?: typeof steps[number]["id"];
  clubId?: string;
  userLabel?: string;
}) {
  const current = steps.findIndex((item) => item.id === step);
  const previous = steps[current - 1];
  const initials = userLabel?.split(/\s+/).slice(0, 2).map((word) => word[0]).join("").toUpperCase();
  const stepHref = (href: string) => clubId && href !== "/welcome/org-type"
    ? `${href}?clubId=${encodeURIComponent(clubId)}` : href;

  return (
    <div className="tb-onb tb-setup">
      <header className="tb-setup__header">
        <a className="tb-onb__brand" href="/welcome" aria-label="TeamBaze setup home">
          <BrandLogo className="tb-setup__logo" />
        </a>
        <div className="tb-setup__account">
          {initials && <span className="tb-onb__avatar" title={userLabel} aria-label={userLabel}>{initials}</span>}
          <form action="/api/auth/signout" method="post"><button type="submit">Sign out</button></form>
        </div>
      </header>
      <main className={current >= 0 ? "tb-setup__layout" : "tb-setup__layout tb-setup__layout--wide"}>
        {current >= 0 && (
          <aside className="tb-setup__rail">
            <h2>Club setup</h2>
            <ol aria-label="Club setup progress">
              {steps.map((item, index) => (
                <li key={item.id} aria-current={index === current ? "step" : undefined}>
                  <span aria-hidden="true">{index < current ? <Check size={14} /> : index + 1}</span>
                  {index < current && !(clubId && index === 0)
                    ? <a href={stepHref(item.href)}>{item.label}</a>
                    : item.label}
                </li>
              ))}
            </ol>
          </aside>
        )}
        <div className="tb-setup__content">
          {current >= 0 && (
            <div className="tb-setup__progress">
              <a href={previous && !(clubId && current === 1) ? stepHref(previous.href) : "/welcome"}>
                <ArrowLeft size={16} aria-hidden="true" /> Back
              </a>
              <span>Step {current + 1} of {steps.length}</span>
            </div>
          )}
          {children}
        </div>
      </main>
    </div>
  );
}
