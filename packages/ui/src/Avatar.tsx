"use client";

import * as React from "react";

export interface AvatarProps extends React.HTMLAttributes<HTMLSpanElement> {
  name: string;
  size?: "sm" | "md" | "lg";
}

/** Initials avatar with accessible name. */
export function Avatar({ name, size = "md", className, ...rest }: AvatarProps) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
  return (
    <span
      role="img"
      aria-label={name}
      title={name}
      className={[`tb-avatar tb-avatar--${size}`, className ?? ""].filter(Boolean).join(" ")}
      {...rest}
    >
      {initials}
    </span>
  );
}
