"use client";

import * as React from "react";

export interface CardProps extends React.HTMLAttributes<HTMLElement> {
  as?: "article" | "section" | "div";
  padded?: boolean;
}

export const Card = React.forwardRef<HTMLElement, CardProps>(
  ({ as = "article", padded = true, className, children, ...rest }, ref) => {
    const Tag = as as "article";
    return (
      <Tag
        ref={ref as React.Ref<HTMLElement>}
        className={["tb-card", padded ? "" : "tb-card--flush", className ?? ""]
          .filter(Boolean)
          .join(" ")}
        {...rest}
      >
        {children}
      </Tag>
    );
  },
);
Card.displayName = "Card";

export interface StatCardProps {
  label: string;
  value: string;
  subtext?: string;
  tone?: "default" | "mint" | "periwinkle" | "danger";
}

/** Figma KPI card: big tabular value + caption (1:836 dashboard row). */
export function StatCard({ label, value, subtext, tone = "default" }: StatCardProps) {
  return (
    <article className={`tb-card tb-stat tb-stat--${tone}`}>
      <p className="tb-stat__label">{label}</p>
      <p className="tb-stat__value">{value}</p>
      {subtext && <p className="tb-stat__sub">{subtext}</p>}
    </article>
  );
}
