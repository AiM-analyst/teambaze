"use client";

import * as React from "react";

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  labelledBy?: string;
}

/** Accessible modal dialog. Focus is placed once on open and never stolen during field edits. */
export function Modal({ open, onClose, title, children, labelledBy }: ModalProps) {
  const titleId = labelledBy ?? "tb-modal-title";
  const closeRef = React.useRef<HTMLButtonElement>(null);
  const onCloseRef = React.useRef(onClose);
  onCloseRef.current = onClose;

  React.useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="tb-overlay" onClick={onClose}>
      <div
        className="tb-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="tb-modal__head">
          <h2 className="tb-modal__title" id={titleId}>
            {title}
          </h2>
          <button ref={closeRef} type="button" className="tb-modal__close" onClick={onClose} aria-label="Close dialog">
            ✕
          </button>
        </div>
        <div className="tb-modal__body">{children}</div>
      </div>
    </div>
  );
}
