"use client";

import * as React from "react";

export interface EmptyStateProps {
  title: string;
  description?: string;
  action?: React.ReactNode;
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div className="tb-empty">
      <p className="tb-empty__title">{title}</p>
      {description && <p className="tb-empty__desc">{description}</p>}
      {action && <div className="tb-empty__action">{action}</div>}
    </div>
  );
}
