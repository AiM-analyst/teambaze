"use client";

import * as React from "react";

export interface SpinnerProps extends React.HTMLAttributes<HTMLSpanElement> {
  label?: string;
  size?: "sm" | "md" | "lg";
}

export function Spinner({ label = "Loading…", size = "md", className, ...rest }: SpinnerProps) {
  return (
    <span
      role="status"
      className={["tb-spinner-wrap", className ?? ""].filter(Boolean).join(" ")}
      {...rest}
    >
      <span className={`tb-spinner tb-spinner--${size}`} aria-hidden="true" />
      <span className="tb-sr-only">{label}</span>
    </span>
  );
}
