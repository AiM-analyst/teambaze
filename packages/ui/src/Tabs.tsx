"use client";

import * as React from "react";

export interface Tab {
  id: string;
  label: string;
  panel: React.ReactNode;
}

export interface TabsProps {
  tabs: Array<Tab>;
  defaultTab?: string;
  label: string;
}

/** WAI-ARIA tablist with arrow-key roving focus. */
export function Tabs({ tabs, defaultTab, label }: TabsProps) {
  const [active, setActive] = React.useState<string>(defaultTab ?? tabs[0]?.id ?? "");
  const listRef = React.useRef<HTMLDivElement>(null);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const ids = tabs.map((t) => t.id);
    const i = ids.indexOf(active);
    const next = e.key === "ArrowRight" ? (i + 1) % ids.length : (i - 1 + ids.length) % ids.length;
    setActive(ids[next]);
    listRef.current
      ?.querySelector<HTMLButtonElement>(`[data-tab="${ids[next]}"]`)
      ?.focus();
  };

  return (
    <div className="tb-tabs">
      <div className="tb-tabs__list" role="tablist" aria-label={label} ref={listRef} onKeyDown={onKeyDown}>
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            data-tab={t.id}
            aria-selected={active === t.id}
            aria-controls={`tb-panel-${t.id}`}
            id={`tb-tab-${t.id}`}
            tabIndex={active === t.id ? 0 : -1}
            className={active === t.id ? "tb-tabs__tab tb-tabs__tab--active" : "tb-tabs__tab"}
            onClick={() => setActive(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tabs.map((t) => (
        <div
          key={t.id}
          role="tabpanel"
          id={`tb-panel-${t.id}`}
          aria-labelledby={`tb-tab-${t.id}`}
          hidden={active !== t.id}
          className="tb-tabs__panel"
        >
          {active === t.id && t.panel}
        </div>
      ))}
    </div>
  );
}
