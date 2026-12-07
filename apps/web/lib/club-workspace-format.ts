import type { ClubDashboardSummary } from "@teambaze/database";

/**
 * Pure display helpers for the Club Admin shell and overview.
 *
 * Kept separate from `club-workspace.ts` (which resolves sessions/cookies and
 * uses React's server cache) so these can be unit tested without a request.
 * No data here is fabricated: every metric card comes from a real summary.
 */

export function displayName(row: {
  displayName: string | null;
  firstName: string | null;
  lastName: string | null;
  email: string;
}): string {
  if (row.displayName?.trim()) return row.displayName.trim();
  const full = `${row.firstName ?? ""} ${row.lastName ?? ""}`.trim();
  return full || row.email;
}

/** Stable, human label for the highest-signal role in the active club. */
export function roleLabel(roles: string[]): string {
  const priority = ["club_owner", "club_admin", "coach", "team_manager", "finance_officer"];
  const chosen = priority.find((key) => roles.includes(key)) ?? roles[0];
  if (!chosen) return "Club Member";
  return chosen
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return (
    (parts[0][0] ?? "").toUpperCase() +
    (parts.length > 1 ? (parts[parts.length - 1][0] ?? "").toUpperCase() : "")
  );
}

export function formatCount(value: number): string {
  return new Intl.NumberFormat("en-GB").format(value);
}

export function formatDate(value: Date | string, options?: Intl.DateTimeFormatOptions): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  return new Intl.DateTimeFormat(
    "en-GB",
    options ?? { day: "numeric", month: "short", year: "numeric" },
  ).format(date);
}

export function formatRelativeDay(value: Date | string, now: Date = new Date()): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  const days = Math.round((now.getTime() - date.getTime()) / 86_400_000);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 0) return formatDate(date, { day: "numeric", month: "short" });
  if (days < 7) return `${days} days ago`;
  return formatDate(date, { day: "numeric", month: "short" });
}

/** Human label for an audit action; unknown actions stay readable, not blank. */
export function activityLabel(action: string): string {
  const map: Record<string, string> = {
    "member.created": "New member added",
    "member.approved": "Membership approved",
    "member.suspended": "Membership suspended",
    "member.reinstated": "Membership reinstated",
    "member.roles.changed": "Roles changed",
    "account.created_oauth": "Account connected with Google",
    "account.mfa_enabled": "Two-factor authentication enabled",
    "account.mfa_disabled": "Two-factor authentication disabled",
  };
  return map[action] ?? action.replace(/[._]/g, " ");
}

/** Card-facing summary with explicit availability (never a fabricated number). */
export function metricCards(summary: ClubDashboardSummary | null) {
  if (!summary) {
    return [] as Array<{
      label: string;
      value: string;
      subtext: string;
      tone: "default" | "mint" | "periwinkle" | "danger";
    }>;
  }
  return [
    {
      label: "Total Members",
      value: formatCount(summary.totalMembers),
      subtext: `${formatCount(summary.activeMembers)} active · ${formatCount(summary.pendingMembers)} pending · ${formatCount(summary.suspendedMembers)} suspended`,
      tone: "mint" as const,
    },
    {
      label: "Active Members",
      value: formatCount(summary.activeMembers),
      subtext: `${formatCount(summary.totalMembers - summary.activeMembers)} not currently active`,
      tone: "periwinkle" as const,
    },
    {
      label: "Pending Applications",
      value: formatCount(summary.pendingApplications),
      subtext: "Awaiting review",
      tone: "default" as const,
    },
    {
      label: "Upcoming Fixtures",
      value: formatCount(summary.upcomingFixtures),
      subtext: `${formatCount(summary.totalTeams)} teams in this club`,
      tone: "default" as const,
    },
  ];
}
