"use client";

import * as React from "react";

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  side?: "left" | "right";
}

/** Slide-in panel: left for mobile nav, right for details. Esc closes. */
export function Drawer({ open, onClose, title, children, side = "left" }: DrawerProps) {
  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="tb-overlay tb-overlay--drawer" onClick={onClose}>
      <div
        className={`tb-drawer tb-drawer--${side}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="tb-drawer__head">
          <h2 className="tb-drawer__title">{title}</h2>
          <button type="button" className="tb-modal__close" onClick={onClose} aria-label="Close panel">
            ✕
          </button>
        </div>
        <div className="tb-drawer__body">{children}</div>
      </div>
    </div>
  );
}
