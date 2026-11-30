"use client";

import * as React from "react";

export type BadgeTone = "mint" | "periwinkle" | "slate" | "danger" | "warning" | "neutral";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
}

/** Figma FIXTURE BADGES & ROLE CHIPS. */
export function Badge({ tone = "neutral", className, children, ...rest }: BadgeProps) {
  return (
    <span className={[`tb-badge tb-badge--${tone}`, className ?? ""].filter(Boolean).join(" ")} {...rest}>
      {children}
    </span>
  );
}

export interface ChipProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  tone?: BadgeTone;
  selected?: boolean;
}

export function Chip({ tone = "neutral", selected = false, className, children, ...rest }: ChipProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={[`tb-chip tb-badge--${tone}`, selected ? "tb-chip--selected" : "", className ?? ""]
        .filter(Boolean)
        .join(" ")}
      {...rest}
    >
      {children}
    </button>
  );
}
