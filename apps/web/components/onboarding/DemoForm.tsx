"use client";

import * as React from "react";

/* Demo-only form wrapper: blocks submission so nothing posts anywhere.
 * Lets pages stay Server Components — interactive state lives here.
 * Every use must sit under a visible "Demo only" Alert. */
export function DemoForm({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <form
      aria-label={label}
      className={className}
      onSubmit={(e) => e.preventDefault()}
    >
      {children}
    </form>
  );
}
