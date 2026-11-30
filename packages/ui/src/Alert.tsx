"use client";

import * as React from "react";

export type AlertTone = "info" | "success" | "warning" | "danger";

export interface AlertProps extends React.HTMLAttributes<HTMLDivElement> {
  tone?: AlertTone;
  title?: string;
}

export function Alert({ tone = "info", title, className, children, role, ...rest }: AlertProps) {
  return (
    <div
      role={role ?? (tone === "danger" || tone === "warning" ? "alert" : "status")}
      className={[`tb-alert tb-alert--${tone}`, className ?? ""].filter(Boolean).join(" ")}
      {...rest}
    >
      {title && <p className="tb-alert__title">{title}</p>}
      <div className="tb-alert__body">{children}</div>
    </div>
  );
}
