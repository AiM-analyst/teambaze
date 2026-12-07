/* Landing icon set — hand-drawn stroke icons in Lucide style.
 * Zero dependencies (lucide-react is not installed; adding it needs approval).
 * No emoji, no arbitrary Unicode symbols. Decorative only: aria-hidden. */

import type { ReactNode } from "react";

type IconProps = { className?: string };

function Base({ className, children }: IconProps & { children: ReactNode }) {
  return (
    <svg
      className={className ? `tb-ic ${className}` : "tb-ic"}
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

/* Organisation / multi-tier hierarchy */
export function OrgIcon(p: IconProps) {
  return (
    <Base {...p}>
      <rect x="4" y="3" width="16" height="18" rx="1.5" />
      <path d="M9 21v-3.5h6V21" />
      <path d="M8 7.5h2M14 7.5h2M8 11h2M14 11h2" />
    </Base>
  );
}

/* Team / athletes */
export function TeamIcon(p: IconProps) {
  return (
    <Base {...p}>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6" />
      <circle cx="17" cy="9" r="2.5" />
      <path d="M16.2 14.4c2.8.4 5.3 2.4 5.3 5.6" />
    </Base>
  );
}

/* League / competition */
export function LeagueIcon(p: IconProps) {
  return (
    <Base {...p}>
      <path d="M8 4h8v5a4 4 0 0 1-8 0V4Z" />
      <path d="M8 5.5H4.5A1.5 1.5 0 0 0 3 7c0 2.4 1.9 4.3 4.3 4.6M16 5.5h3.5A1.5 1.5 0 0 1 21 7c0 2.4-1.9 4.3-4.3 4.6" />
      <path d="M12 13v4M8.5 21h7M10 17h4" />
    </Base>
  );
}

/* Fixtures / schedules */
export function FixtureIcon(p: IconProps) {
  return (
    <Base {...p}>
      <rect x="3.5" y="5" width="17" height="16" rx="2" />
      <path d="M8 3v4M16 3v4M3.5 10h17" />
      <path d="m10.5 14.5 1.8 1.8 3.2-3.6" />
    </Base>
  );
}

/* Communication / community */
export function CommsIcon(p: IconProps) {
  return (
    <Base {...p}>
      <path d="M4 10.5v3a1 1 0 0 0 1 1h2l5 4v-13l-5 4H5a1 1 0 0 0-1 1Z" />
      <path d="M16.5 9a4.2 4.2 0 0 1 0 6M19 6.8a7.4 7.4 0 0 1 0 10.4" />
    </Base>
  );
}

/* Payments / finance */
export function PayIcon(p: IconProps) {
  return (
    <Base {...p}>
      <rect x="2.5" y="5.5" width="19" height="13" rx="2" />
      <path d="M2.5 10h19" />
      <path d="M6 15h4" />
    </Base>
  );
}

/* Club / safeguarding shield */
export function ShieldIcon(p: IconProps) {
  return (
    <Base {...p}>
      <path d="M12 2.5 4.5 5.5v6c0 4.6 3.2 8 7.5 10 4.3-2 7.5-5.4 7.5-10v-6L12 2.5Z" />
      <path d="m9 11.5 2.2 2.2 4.3-4.2" />
    </Base>
  );
}

/* Football — circle-dot */
export function SoccerIcon(p: IconProps) {
  return (
    <Base {...p}>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" />
    </Base>
  );
}

/* Basketball — seamed ball */
export function BasketballIcon(p: IconProps) {
  return (
    <Base {...p}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 3v18M3 12h18" />
      <path d="M5.8 5.8c1.8 2.4 1.8 10 0 12.4M18.2 5.8c-1.8 2.4-1.8 10 0 12.4" />
    </Base>
  );
}

/* Cricket & multi-sport — pulse/activity */
export function CricketIcon(p: IconProps) {
  return (
    <Base {...p}>
      <path d="M22 12h-4l-3 8L9 4l-3 8H2" />
    </Base>
  );
}

/* Sideline mobile companion */
export function PhoneIcon(p: IconProps) {
  return (
    <Base {...p}>
      <rect x="7" y="2.5" width="10" height="19" rx="2.5" />
      <path d="M11 18.5h2" />
    </Base>
  );
}

/* Matchsheet ratification */
export function SheetIcon(p: IconProps) {
  return (
    <Base {...p}>
      <rect x="5" y="4.5" width="14" height="17" rx="2" />
      <rect x="9" y="2.5" width="6" height="4" rx="1" />
      <path d="m9.5 13.5 2 2 3.5-4" />
    </Base>
  );
}

/* Zero re-entry sync */
export function SyncIcon(p: IconProps) {
  return (
    <Base {...p}>
      <path d="M21 12a9 9 0 1 1-2.6-6.4" />
      <path d="M21 3v6h-6" />
    </Base>
  );
}

/* Play affordance for the secondary hero CTA */
export function PlayIcon(p: IconProps) {
  return (
    <Base {...p}>
      <circle cx="12" cy="12" r="9" />
      <path d="m10 8.5 6 3.5-6 3.5v-7Z" fill="currentColor" stroke="none" />
    </Base>
  );
}

/* Account / profile */
export function AccountIcon(p: IconProps) {
  return (
    <Base {...p}>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="10" r="3" />
      <path d="M5.5 19.5c1-3.2 3.5-5 6.5-5s5.5 1.8 6.5 5" />
    </Base>
  );
}

/* Mobile menu */
export function MenuIcon(p: IconProps) {
  return (
    <Base {...p}>
      <path d="M4 7h16M4 12h16M4 17h16" />
    </Base>
  );
}

/* Check for checklist and trust indicators */
export function CheckIcon(p: IconProps) {
  return (
    <Base {...p}>
      <path d="m4.5 12.5 5 5 10-11" />
    </Base>
  );
}

/* Chevron for compact action rows */
export function ChevronIcon(p: IconProps) {
  return (
    <Base {...p}>
      <path d="m9 6 6 6-6 6" />
    </Base>
  );
}

/* ---- Stitch landing set ---- */

/* Filled check inside a circle — badge and status pills */
export function CheckCircleIcon(p: IconProps) {
  return (
    <Base {...p}>
      <circle cx="12" cy="12" r="9" />
      <path d="m8.5 12.2 2.4 2.4 4.6-5" />
    </Base>
  );
}

/* Forward arrow — "Learn more" links and primary CTAs */
export function ArrowRightIcon(p: IconProps) {
  return (
    <Base {...p}>
      <path d="M4 12h15M13 6l6 6-6 6" />
    </Base>
  );
}

/* Group of people — member management */
export function GroupsIcon(p: IconProps) {
  return (
    <Base {...p}>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3 20c0-3.3 2.7-5.6 6-5.6s6 2.3 6 5.6" />
      <path d="M16 5.2a3.2 3.2 0 0 1 0 6.1" />
      <path d="M17.4 14.8c2.2.6 3.6 2.3 3.6 4.6" />
    </Base>
  );
}

/* Shield with a person — club admin */
export function AdminIcon(p: IconProps) {
  return (
    <Base {...p}>
      <path d="M12 3 5 6v5.5c0 4.2 2.9 7.6 7 9.5 4.1-1.9 7-5.3 7-9.5V6l-7-3Z" />
      <circle cx="12" cy="10.5" r="2" />
      <path d="M8.8 16.2c.5-1.6 1.7-2.5 3.2-2.5s2.7.9 3.2 2.5" />
    </Base>
  );
}

/* Whistle — coaches */
export function WhistleIcon(p: IconProps) {
  return (
    <Base {...p}>
      <path d="M13.5 8.5h6.2a1.3 1.3 0 0 1 0 2.6h-1.4" />
      <circle cx="8.5" cy="14" r="5" />
      <path d="M13.5 14V8.5" />
      <path d="M6.5 12.5h4" />
    </Base>
  );
}

/* Single person — players */
export function PersonIcon(p: IconProps) {
  return (
    <Base {...p}>
      <circle cx="12" cy="8" r="3.6" />
      <path d="M5 20.5c0-3.6 3.1-6.2 7-6.2s7 2.6 7 6.2" />
    </Base>
  );
}

/* Two adults and a child — parents and supporters */
export function FamilyIcon(p: IconProps) {
  return (
    <Base {...p}>
      <circle cx="7.5" cy="7" r="2.6" />
      <circle cx="16.5" cy="7" r="2.6" />
      <circle cx="12" cy="15.5" r="2.2" />
      <path d="M3 18.5c0-2.6 2-4.4 4.5-4.4" />
      <path d="M21 18.5c0-2.6-2-4.4-4.5-4.4" />
      <path d="M8.6 21c.4-1.9 1.7-3 3.4-3s3 1.1 3.4 3" />
    </Base>
  );
}

/* Star — trust rating row */
export function StarIcon(p: IconProps) {
  return (
    <Base {...p}>
      <path d="m12 3.6 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.5 9.8l5.9-.9L12 3.6Z" />
    </Base>
  );
}

/* Social marks — footer */
export function FacebookIcon(p: IconProps) {
  return (
    <Base {...p}>
      <path d="M14.5 21v-7.5h2.6l.4-3h-3V8.6c0-.9.3-1.5 1.6-1.5H17.6V4.4A21 21 0 0 0 15.3 4.3c-2.3 0-3.9 1.4-3.9 4v2.2H8.8v3h2.6V21" />
    </Base>
  );
}

export function InstagramIcon(p: IconProps) {
  return (
    <Base {...p}>
      <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
      <circle cx="12" cy="12" r="3.8" />
      <circle cx="16.9" cy="7.1" r="0.9" fill="currentColor" stroke="none" />
    </Base>
  );
}

export function YouTubeIcon(p: IconProps) {
  return (
    <Base {...p}>
      <rect x="2.5" y="5.5" width="19" height="13" rx="4" />
      <path d="m10.4 9.4 4.6 2.6-4.6 2.6V9.4Z" />
    </Base>
  );
}
