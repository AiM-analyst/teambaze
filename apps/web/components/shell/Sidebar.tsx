"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { NavGroup } from "./nav-config";

export interface SidebarProps {
  groups: Array<NavGroup>;
  clubName?: string;
  userName?: string;
  userRole?: string;
  activeId?: string;
}

export function Sidebar({
  groups,
  clubName = "Apex Athletic Club",
  userName = "Alex Morgan",
  userRole = "Club Administrator",
  activeId,
}: SidebarProps) {
  const pathname = usePathname();
  return (
    <aside className="tb-sidebar" aria-label="Primary">
      <div className="tb-sidebar__brand">
        <span className="tb-sidebar__mark" aria-hidden="true">
          TB
        </span>
        <span className="tb-sidebar__wordmark">{clubName}</span>
      </div>
      <nav className="tb-sidebar__nav">
        {groups.map((g) => (
          <section key={g.id} aria-labelledby={`tb-nav-${g.id}`}>
            <h2 className="tb-sidebar__heading" id={`tb-nav-${g.id}`}>
              {g.heading}
            </h2>
            <ul className="tb-sidebar__list">
              {g.links.map((l) => {
                const active = activeId ? l.id === activeId : pathname === l.href;
                return (
                  <li key={l.id}>
                    <Link
                      href={l.href}
                      aria-current={active ? "page" : undefined}
                      className={active ? "tb-sidebar__link tb-sidebar__link--active" : "tb-sidebar__link"}
                    >
                      {l.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </nav>
      <div className="tb-sidebar__foot">
        <a className="tb-sidebar__ai" href="/ask-ai">
          <span aria-hidden="true">✦</span> Ask TeamBaze AI
        </a>
        <div className="tb-sidebar__profile">
          <span className="tb-sidebar__avatar" aria-hidden="true">
            AM
          </span>
          <div className="tb-sidebar__who">
            <p className="tb-sidebar__name">{userName}</p>
            <p className="tb-sidebar__role">{userRole}</p>
          </div>
        </div>
        <p className="tb-sidebar__powered">Everything Behind the Game.</p>
      </div>
    </aside>
  );
}
