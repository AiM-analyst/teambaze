import * as React from "react";
import { Alert, Badge } from "@teambaze/ui";
import { OnboardingShell } from "../../../components/onboarding/OnboardingShell";
import { DemoForm } from "../../../components/onboarding/DemoForm";

/* Shared wrapper for the 4-step club setup flow. Server-rendered; all forms
 * are DemoForm (preventDefault). Nothing persists — steps are demo copy. */
export function ClubFlow({
  step,
  stepLabel,
  done,
  title,
  lede,
  children,
  backHref,
  backLabel,
  nextHref,
  nextLabel,
}: {
  step: string;
  stepLabel: string;
  done: number;
  title: string;
  lede: string;
  children: React.ReactNode;
  backHref: string;
  backLabel: string;
  nextHref: string;
  nextLabel: string;
}) {
  return (
    <OnboardingShell step={step}>
      <a className="tb-onb__back" href={backHref}>
        ← {backLabel}
      </a>
      <div className="tb-join">
        <p className="tb-onb__stepmeta">
          <Badge tone="periwinkle">{stepLabel}</Badge>
          <span>Club setup · demo copy</span>
        </p>
        <h1>{title}</h1>
        <p>{lede}</p>
        <div
          className="tb-onb__stepbar tb-onb__stepbar--4"
          aria-hidden="true"
        >
          {[0, 1, 2, 3].map((i) => (
            <span
              key={i}
              className={
                i < done
                  ? "tb-onb__stepbar--done"
                  : i === done
                    ? "tb-onb__stepbar--now"
                    : ""
              }
            />
          ))}
        </div>
      </div>
      <Alert tone="info" title="Demo only — nothing is saved">
        Every field, row, and review item in this flow is illustrative copy.
        Submitting saves nothing and launches no club.
      </Alert>
      {children}
      <DemoForm label="Club setup navigation (demo)">
        <nav className="tb-onb__stepnav" aria-label="Club setup actions">
          <a className="tb-onb__back" href={backHref}>
            ← {backLabel}
          </a>
          <a className="tb-btn tb-btn--primary tb-btn--md" href={nextHref}>
            <span className="tb-btn__label">{nextLabel}</span>
            <span className="tb-btn__arrow" aria-hidden="true">
              →
            </span>
          </a>
        </nav>
      </DemoForm>
    </OnboardingShell>
  );
}
