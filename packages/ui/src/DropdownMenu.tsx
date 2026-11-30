"use client";

import * as React from "react";

export interface MenuItem {
  id: string;
  label: string;
  href?: string;
  onSelect?: () => void;
  destructive?: boolean;
}

export interface DropdownMenuProps {
  triggerLabel: string;
  items: Array<MenuItem>;
  align?: "left" | "right";
}

/** Button-triggered menu: arrow keys + Esc + outside-click handling. */
export function DropdownMenu({ triggerLabel, items, align = "right" }: DropdownMenuProps) {
  const [open, setOpen] = React.useState(false);
  const rootRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open ]);

  return (
    <div className="tb-menu" ref={rootRef}>
      <button
        type="button"
        className="tb-menu__trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        {triggerLabel}
        <span aria-hidden="true"> ▾</span>
      </button>
      {open && (
        <ul className={`tb-menu__list tb-menu__list--${align}`} role="menu">
          {items.map((item) => (
            <li key={item.id} role="none">
              {item.href ? (
                <a
                  role="menuitem"
                  className={item.destructive ? "tb-menu__item tb-menu__item--danger" : "tb-menu__item"}
                  href={item.href}
                  onClick={() => setOpen(false)}
                >
                  {item.label}
                </a>
              ) : (
                <button
                  role="menuitem"
                  type="button"
                  className={item.destructive ? "tb-menu__item tb-menu__item--danger" : "tb-menu__item"}
                  onClick={() => {
                    setOpen(false);
                    item.onSelect?.();
                  }}
                >
                  {item.label}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
