"use client";

import * as React from "react";

export interface ProgressBarProps extends React.HTMLAttributes<HTMLDivElement> {
  value: number;
  max?: number;
  label: string;
  tone?: "mint" | "periwinkle";
}

export function ProgressBar({ value, max = 100, label, tone = "mint", className, ...rest }: ProgressBarProps) {
  const pct = Math.min(100, Math.max(0, (value / max) * 100));
  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(value)}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-label={label}
      className={["tb-progress", className ?? ""].filter(Boolean).join(" ")}
      {...rest}
    >
      <div className={`tb-progress__fill tb-progress__fill--${tone}`} style={{ width: `${pct}%` }} />
    </div>
  );
}
