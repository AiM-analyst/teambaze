"use client";

import * as React from "react";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "destructive" | "social";
export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  fullWidth?: boolean;
}

function cx(...parts: Array<string | false | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

/**
 * Figma INTERACTIVE BUTTONS: mint pill with navy text, hover 1.02 + halo,
 * spinner loading state, subdued disabled state.
 */
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = "primary",
      size = "md",
      loading = false,
      fullWidth = false,
      disabled,
      className,
      children,
      type = "button",
      ...rest
    },
    ref,
  ) => (
    <button
      ref={ref}
      type={type}
      disabled={disabled ?? loading}
      aria-busy={loading || undefined}
      className={cx(
        "tb-btn",
        `tb-btn--${variant}`,
        `tb-btn--${size}`,
        fullWidth && "tb-btn--full",
        loading && "tb-btn--loading",
        className,
      )}
      {...rest}
    >
      {loading && (
        <span className="tb-btn__spinner" aria-hidden="true">
          <span />
        </span>
      )}
      <span className="tb-btn__label">{children}</span>
      {variant === "primary" && !loading && (
        <span className="tb-btn__arrow" aria-hidden="true">
          →
        </span>
      )}
    </button>
  ),
);
Button.displayName = "Button";
