"use client";

import * as React from "react";
import { Drawer } from "@teambaze/ui";
import type { NavGroup } from "./nav-config";
import { Sidebar } from "./Sidebar";
import { Topbar, type TopbarClub } from "./Topbar";

const HEX_COLOUR = /^#[0-9a-f]{6}$/i;

function validHex(value: string | null | undefined, fallback: string) {
  return HEX_COLOUR.test(value ?? "") ? value! : fallback;
}

/** Pick readable text for a club colour used as a filled surface. */
function foregroundFor(hex: string) {
  const red = Number.parseInt(hex.slice(1, 3), 16) / 255;
  const green = Number.parseInt(hex.slice(3, 5), 16) / 255;
  const blue = Number.parseInt(hex.slice(5, 7), 16) / 255;
  const luminance = [red, green, blue].map((channel) =>
    channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
  ).reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index], 0);
  return luminance > 0.48 ? "#0b1c30" : "#ffffff";
}

/**
 * Same Figma shell frame as before (sidebar + topbar + content + mobile
 * drawer). All display values arrive from the server-resolved workspace;
 * the navigation array is already filtered by the user's permissions.
 */
export interface AppShellProps {
  groups: Array<NavGroup>;
  title: string;
  activeId?: string;
  club: { id: string; name: string; logoUrl: string | null; primaryColour?: string | null; secondaryColour?: string | null };
  clubAdmin?: boolean;
  clubs: TopbarClub[];
  user: { name: string; email: string; initials: string; profileImageUrl?: string | null };
  roleLabel: string;
  children: React.ReactNode;
}

export function AppShell({
  groups,
  clubAdmin,
  title,
  activeId,
  club,
  clubs,
  user,
  roleLabel,
  children,
}: AppShellProps) {
  const [navOpen, setNavOpen] = React.useState(false);
  const primary = validHex(club.primaryColour, "#5cfcd3");
  const secondary = validHex(club.secondaryColour, "#151b2a");
  const themeStyle = {
    // The dashboard design tokens are deliberately remapped per tenant here.
    // Every page inside the shell inherits these values, including shared UI
    // primitives and pages that do not know about the club object themselves.
    "--tb-club-primary": primary,
    "--tb-club-secondary": secondary,
    "--tb-club-on-primary": foregroundFor(primary),
    "--tb-club-on-secondary": foregroundFor(secondary),
    // Legacy brand aliases are still used by a few workspace-specific pages
    // and by the shared @teambaze/ui primitives. Keep them tenant-aware too.
    "--tb-brand-ink": secondary,
    "--tb-pitch-green": secondary,
    "--tb-navy": secondary,
    "--tb-navy-950": secondary,
    "--tb-navy-900": secondary,
    "--tb-navy-800": secondary,
    "--tb-navy-700": `color-mix(in srgb, ${secondary} 80%, white)`,
    "--tb-surface-dark": secondary,
    "--tb-surface-dark-2": secondary,
    "--tb-mint": primary,
    "--tb-mint-500": primary,
    "--tb-mint-400": primary,
    "--tb-mint-100": `color-mix(in srgb, ${primary} 16%, white)`,
    "--tb-teal": primary,
    "--tb-accent": primary,
    "--tb-accent-strong": secondary,
    "--tb-success": primary,
    "--tb-success-bg": `color-mix(in srgb, ${primary} 16%, white)`,
    "--d-primary-container": secondary,
    "--d-secondary": secondary,
    "--d-secondary-fixed": primary,
    "--d-secondary-fixed-dim": `color-mix(in srgb, ${primary} 84%, #000)`,
    "--d-on-secondary-fixed": foregroundFor(primary),
    "--d-on-secondary-fixed-variant": foregroundFor(primary),
    "--d-secondary-container": primary,
    "--d-on-secondary-container": foregroundFor(primary),
  } as React.CSSProperties;

  const sidebar = (
    <Sidebar
      groups={groups}
      clubName={club.name}
      clubLogo={club.logoUrl}
      clubColour={club.primaryColour}
      clubSecondaryColour={club.secondaryColour}
      clubMeta={clubs.length > 1 ? `${clubs.length} clubs • Active` : "Active club"}
      userName={user.name}
      userRole={roleLabel}
      userInitials={user.initials}
      userImage={user.profileImageUrl}
      activeId={activeId}
    />
  );

  return (
    <div
      className={clubAdmin ? "tb-shell tb-shell--club-admin" : "tb-shell"}
      style={themeStyle}
    >
      <div className="tb-shell__sidebar">{sidebar}</div>
      <div className="tb-shell__main">
        <Topbar
          title={title}
          clubAdmin={clubAdmin}
          canOpenSettings={groups.some((group) => group.links.some((link) => link.id === "settings"))}
          userName={user.name}
          clubName={club.name}
          activeClubId={club.id}
          clubs={clubs}
          showMenuButton
          onMenuClick={() => setNavOpen(true)}
        />
        <main className="tb-shell__content">{children}</main>
      </div>
      <Drawer open={navOpen} onClose={() => setNavOpen(false)} title="TeamBaze navigation" side="left">
        <div onClick={(event) => { if ((event.target as HTMLElement).closest("a")) setNavOpen(false); }}>{sidebar}</div>
      </Drawer>
    </div>
  );
}
