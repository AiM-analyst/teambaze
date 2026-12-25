"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { DropdownMenu, SearchInput } from "@teambaze/ui";
import { ChevronRight, Menu } from "lucide-react";
import { ThemeToggle } from "./ThemeToggle";

export interface TopbarClub {
  id: string;
  name: string;
}

export interface TopbarProps {
  title: string;
  clubAdmin?: boolean;
  canOpenSettings?: boolean;
  userName: string;
  clubName: string;
  activeClubId: string | null;
  clubs: TopbarClub[];
  onMenuClick?: () => void;
  showMenuButton?: boolean;
}

/**
 * The Figma topbar frame, with the demo date/bell/name removed and real
 * account + club controls in their place.
 *
 * Switching clubs posts to the server, which re-validates membership and
 * permissions before writing the preference cookie. `router.refresh()` then
 * re-renders the layout and every page with the new tenant.
 */
export function Topbar({
  title,
  clubAdmin,
  canOpenSettings,
  userName,
  clubName,
  activeClubId,
  clubs,
  onMenuClick,
  showMenuButton = false,
}: TopbarProps) {
  const router = useRouter();
  const [switching, setSwitching] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  async function switchClub(clubId: string) {
    if (switching) return;
    setSwitching(clubId);
    setError(null);
    try {
      const res = await fetch("/api/clubs/switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clubId }),
      });
      if (!res.ok) {
        setError("That club could not be selected. Reload and try again.");
        return;
      }
      router.refresh();
    } catch {
      setError("That club could not be selected. Check your connection and try again.");
    } finally {
      setSwitching(null);
    }
  }

  async function signOut() {
    await fetch("/api/auth/signout", { method: "POST" }).catch(() => undefined);
    window.location.assign("/sign-in");
  }

  const clubItems = clubs.map((c) => ({
    id: `club-${c.id}`,
    label: c.id === activeClubId ? `✓ ${c.name}` : c.name,
    onSelect: () => void switchClub(c.id),
  }));

  if (clubAdmin) clubItems.push({ id: "create-club", label: "Create or join a club", onSelect: () => void router.push("/welcome") });

  return (
    <header className="tb-topbar">
      {showMenuButton && (
        <button
          type="button"
          className="tb-topbar__menu"
          onClick={onMenuClick}
          aria-label="Open navigation"
        >
          <Menu size={20} aria-hidden="true" />
        </button>
      )}
      <div className="tb-topbar__lead">
        <div className="tb-topbar__crumbs">
          <span className="tb-topbar__crumb">{clubAdmin ? "Club admin" : "Dashboard"}</span>
          <span className="tb-topbar__sep" aria-hidden="true">
            <ChevronRight size={20} />
          </span>
          <span className="tb-topbar__title">{title}</span>
        </div>
        <span className="tb-topbar__context">
          <span className="tb-topbar__context-dot" aria-hidden="true" />
          {clubName}
        </span>
      </div>
      {!clubAdmin && <div className="tb-topbar__search">
        <SearchInput label="Search fixtures, athletes" placeholder="Search fixtures, athletes..." />
      </div>}
      <div className="tb-topbar__actions">
        {error && (
          <span className="tb-topbar__error" role="alert">
            {error}
          </span>
        )}
        <ThemeToggle />
        <DropdownMenu
          triggerLabel={clubName}
          items={
            clubItems.length > 0
              ? clubItems
              : [{ id: "no-club", label: "No active club", onSelect: () => undefined }]
          }
          align="right"
        />
        <DropdownMenu
          triggerLabel={userName}
          items={[
            ...(canOpenSettings ? [{ id: "profile", label: "Settings", href: "/settings" }] : []),
            { id: "signout", label: "Sign out", destructive: true, onSelect: () => void signOut() },
          ]}
          align="right"
        />
      </div>
    </header>
  );
}
