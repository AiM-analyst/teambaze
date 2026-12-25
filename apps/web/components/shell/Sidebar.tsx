"use client";

import { useEffect, useId, useState, type CSSProperties } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { NavGroup } from "./nav-config";
import {
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  Bot,
  Building2,
  ChartColumn,
  ChevronDown,
  ChevronRight,
  CircleDollarSign,
  CreditCard,
  FileText,
  Globe,
  Goal,
  LayoutDashboard,
  Link2,
  LockKeyhole,
  Mail,
  Menu,
  MessageCircle,
  MessageSquare,
  Megaphone,
  Send,
  ShoppingBag,
  Palette,
  PenLine,
  Receipt,
  Repeat,
  Settings,
  ShieldCheck,
  Share2,
  Sparkles,
  TriangleAlert,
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
  CalendarClock,
  Megaphone,
  MessageCircle,
  MessageSquare,
  PenLine,
  ShieldCheck,
  Building2,
  Bot,
  Link2,
  LockKeyhole,
  Mail,
  Menu,
  Share2,
  Goal,
  Repeat,
  Receipt,
  CircleDollarSign,
  CreditCard,
  FileText,
  Send,
  ShoppingBag,
  Palette,
  ChartColumn,
  Globe,
  Settings,
  Sparkles,
  TriangleAlert,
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
  const [openGroups, setOpenGroups] = useState<Set<string>>(
    () => new Set(groups.filter((group) => group.heading).map((group) => group.id)),
  );
  const accent = /^#[0-9a-f]{6}$/i.test(clubColour ?? "") ? clubColour : undefined;
  const secondary = /^#[0-9a-f]{6}$/i.test(clubSecondaryColour ?? "") ? clubSecondaryColour : undefined;
  const clubInitial = clubName.trim().charAt(0).toUpperCase() || "C";
  const themeStyle = {
    "--tb-club-primary": accent ?? "#5cfcd3",
    "--tb-club-secondary": secondary ?? "#243047",
  } as CSSProperties;

  useEffect(() => {
    if (!activeId) return;
    const activeGroup = groups.find((group) => group.links.some((link) => link.id === activeId));
    if (!activeGroup?.heading) return;
    setOpenGroups((current) => current.has(activeGroup.id) ? current : new Set(current).add(activeGroup.id));
  }, [activeId, groups]);

  function toggleGroup(groupId: string) {
    setOpenGroups((current) => {
      const next = new Set(current);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  }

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

        <nav className="tb-sidebar__nav">
          {groups.map((g) => (
            <div className="tb-sidebar__group" key={g.id}>
              {g.heading && (
                <button
                  type="button"
                  className="tb-sidebar__group-toggle"
                  aria-expanded={openGroups.has(g.id)}
                  aria-controls={`${navigationId}-${g.id}-list`}
                  onClick={() => toggleGroup(g.id)}
                >
                  <span>{g.heading}</span>
                  <ChevronDown size={16} aria-hidden="true" />
                </button>
              )}
              <ul
                id={g.heading ? `${navigationId}-${g.id}-list` : undefined}
                className="tb-sidebar__list"
                aria-label={g.heading || "Dashboard"}
                hidden={Boolean(g.heading) && !openGroups.has(g.id)}
              >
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
