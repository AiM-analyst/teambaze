"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { NavGroup } from "./nav-config";
import {
  CalendarCheck,
  CalendarDays,
  ChartColumn,
  ChevronRight,
  ChevronsUpDown,
  Globe,
  Goal,
  LayoutDashboard,
  Megaphone,
  Receipt,
  Repeat,
  Settings,
  Sparkles,
  Users,
  UsersRound,
  type LucideIcon,
} from "lucide-react";

/** Resolves a NavLink.icon key to its Lucide component. */
const NAV_ICONS: Record<string, LucideIcon> = {
  LayoutDashboard,
  Users,
  UsersRound,
  CalendarDays,
  CalendarCheck,
  Megaphone,
  Goal,
  Repeat,
  Receipt,
  ChartColumn,
  Globe,
  Settings,
};

export interface SidebarProps {
  groups: Array<NavGroup>;
  clubName: string;
  clubLogo?: string | null;
  clubMeta?: string;
  userName: string;
  userRole: string;
  userInitials: string;
  activeId?: string;
  onClubClick?: () => void;
}

/**
 * Club Admin sidebar — the Stitch dashboard rail.
 *
 * Structure and class names follow the supplied design. Every value is real:
 * the club, the signed-in user, their role, and the nav list that the server
 * already filtered by deny-wins permissions. Nothing here decides access.
 */
export function Sidebar({
  groups,
  clubName,
  clubLogo = null,
  clubMeta,
  userName,
  userRole,
  userInitials,
  activeId,
  onClubClick,
}: SidebarProps) {
  const pathname = usePathname();
  const clubInitial = clubName.trim().charAt(0).toUpperCase() || "C";

  return (
    <aside className="tb-sidebar" aria-label="Primary">
      <div className="tb-sidebar__top">
        <div className="tb-sidebar__brand">
          <span className="tb-sidebar__mark" aria-hidden="true">
            {clubLogo ? (
              // eslint-disable-next-line @next/next/no-img-element -- user-supplied club logo URL
              <img src={clubLogo} alt="" className="tb-sidebar__logo" />
            ) : (
              "TB"
            )}
          </span>
          <span className="tb-sidebar__wordmark">TeamBaze</span>
        </div>

        <div className="tb-sidebar__clubwrap">
          <button
            type="button"
            className="tb-sidebar__club"
            onClick={onClubClick}
            aria-label={`Active club: ${clubName}`}
          >
            <span className="tb-sidebar__clubmark" aria-hidden="true">
              {clubInitial}
            </span>
            <span className="tb-sidebar__clubtext">
              <span className="tb-sidebar__clubname">{clubName}</span>
              <span className="tb-sidebar__clubmeta">{clubMeta ?? "Active club"}</span>
            </span>
            <ChevronsUpDown size={20} aria-hidden="true" />
          </button>
        </div>

        <div className="tb-sidebar__aiwrap">
          <Link className="tb-sidebar__ai" href="/ask-ai">
            <span className="tb-sidebar__ai-label">
              <Sparkles size={20} aria-hidden="true" />
              Ask TeamBaze AI
            </span>
            <span className="tb-sidebar__ai-dot" aria-hidden="true" />
          </Link>
        </div>

        <nav className="tb-sidebar__nav">
          {groups.map((g) => (
            <div className="tb-sidebar__group" key={g.id}>
              <h2 className="tb-sidebar__heading" id={`tb-nav-${g.id}`}>
                {g.heading}
              </h2>
              <ul className="tb-sidebar__list" aria-labelledby={`tb-nav-${g.id}`}>
                {g.links.map((l) => {
                  const active = activeId ? l.id === activeId : pathname === l.href;
                  return (
                    <li key={l.id}>
                      <Link
                        href={l.href}
                        aria-current={active ? "page" : undefined}
                        className={
                          active
                            ? "tb-sidebar__link tb-sidebar__link--active"
                            : "tb-sidebar__link"
                        }
                      >
                        {(() => {
            const Icon = (l.icon && NAV_ICONS[l.icon]) || ChevronRight;
            return <Icon size={20} aria-hidden="true" />;
          })()}
                        <span>{l.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
      </div>

      <div className="tb-sidebar__foot">
        <div className="tb-sidebar__profile">
          <span className="tb-sidebar__avatar" aria-hidden="true">
            {userInitials}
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
