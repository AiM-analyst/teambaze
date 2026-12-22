"use client";

import { useId, type CSSProperties } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { NavGroup } from "./nav-config";
import {
  CalendarCheck,
  CalendarDays,
  ChartColumn,
  ChevronRight,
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
  clubColour?: string | null;
  clubSecondaryColour?: string | null;
  clubMeta?: string;
  userName: string;
  userRole: string;
  userInitials: string;
  userImage?: string | null;
  activeId?: string;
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
  userName,
  userRole,
  userInitials,
  userImage,
  activeId,
  clubColour,
  clubSecondaryColour,
}: SidebarProps) {
  const pathname = usePathname();
  const navigationId = useId();
  const accent = /^#[0-9a-f]{6}$/i.test(clubColour ?? "") ? clubColour : undefined;
  const secondary = /^#[0-9a-f]{6}$/i.test(clubSecondaryColour ?? "") ? clubSecondaryColour : undefined;
  const clubInitial = clubName.trim().charAt(0).toUpperCase() || "C";
  const themeStyle = {
    "--tb-club-primary": accent ?? "#5cfcd3",
    "--tb-club-secondary": secondary ?? "#243047",
  } as CSSProperties;

  return (
    <aside className="tb-sidebar" aria-label="Primary" style={themeStyle}>
      <div className="tb-sidebar__top">
        <div className="tb-sidebar__brand">
          <span className="tb-sidebar__clubbrandmark" aria-hidden="true">
            {clubLogo ? (
              // eslint-disable-next-line @next/next/no-img-element -- club-owned crest
              <img src={clubLogo} alt="" className="tb-sidebar__logo" />
            ) : clubInitial}
          </span>
          <span className="tb-sidebar__clubbrandtext">
            <span className="tb-sidebar__wordmark">{clubName}</span>
            <span className="tb-sidebar__brandmeta">Club workspace</span>
          </span>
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
              <h2 className="tb-sidebar__heading" id={`${navigationId}-${g.id}`}>
                {g.heading}
              </h2>
              <ul className="tb-sidebar__list" aria-labelledby={`${navigationId}-${g.id}`}>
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
            {userImage ? <img src={userImage} alt="" className="tb-sidebar__avatar-image" /> : userInitials}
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
