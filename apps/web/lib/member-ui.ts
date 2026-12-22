/**
 * Pure presentation helpers for the Members workspace.
 *
 * Nothing here authorises anything: `can*` functions only decide whether to
 * RENDER a control. The server re-checks every permission on every request.
 */

export const MEMBER_STATUSES = [
  "pending",
  "active",
  "suspended",
  "rejected",
  "inactive",
] as const;
export type MemberStatus = (typeof MEMBER_STATUSES)[number];

export const MEMBER_TYPES = ["player", "parent", "staff", "fan", "general"] as const;
export type MemberType = (typeof MEMBER_TYPES)[number];

/** Mirrors packages/database's PROTECTED_CLUB_ROLES; backend remains final. */
export const PROTECTED_ROLES: readonly string[] = ["club_owner"];

/**
 * Roles that carry authority over other members. A junior (under-18) member
 * can never hold one — mirrors STAFF_ROLES in @teambaze/database, kept here
 * so the client can disable the option without importing server code.
 */
export const STAFF_ROLE_KEYS: readonly string[] = [
  "club_owner",
  "club_admin",
  "webmaster",
  "finance_officer",
  "coach",
  "team_manager",
];

export type BadgeTone = "mint" | "periwinkle" | "warning" | "danger" | "slate";

export function statusTone(status: string): BadgeTone {
  switch (status) {
    case "active":
      return "mint";
    case "pending":
      return "warning";
    case "suspended":
      return "danger";
    default:
      return "slate";
  }
}

export function statusLabel(status: string): string {
  return status ? status.charAt(0).toUpperCase() + status.slice(1) : "Unknown";
}

export function typeLabel(type: string | null | undefined): string {
  if (!type) return "—";
  return type.charAt(0).toUpperCase() + type.slice(1);
}

export function roleLabel(key: string): string {
  const known: Record<string, string> = {
    club_owner: "Club Owner",
    club_admin: "Club Admin",
    team_manager: "Team Manager",
    finance_officer: "Finance Officer",
    coach: "Coach",
    player: "Player",
    parent: "Parent",
    fan: "Fan",
    webmaster: "Webmaster",
    volunteer: "Volunteer",
  };
  return (
    known[key] ??
    key
      .split("_")
      .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
      .join(" ")
  );
}

export function memberName(member: {
  user?: { displayName?: string | null; firstName?: string | null; lastName?: string | null; email?: string | null };
}): string {
  const u = member.user;
  if (!u) return "Unknown member";
  if (u.displayName?.trim()) return u.displayName.trim();
  const full = `${u.firstName ?? ""} ${u.lastName ?? ""}`.trim();
  return full || u.email || "Unknown member";
}

export function formatDateOrDash(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

/** UI gating only — the backend independently checks every action. */
export function canCreate(permissions: readonly string[]): boolean {
  return permissions.includes("members.create");
}
export function canApprove(permissions: readonly string[]): boolean {
  return permissions.includes("members.approve");
}
export function canSuspend(permissions: readonly string[]): boolean {
  return permissions.includes("members.suspend");
}
export function canManageRoles(permissions: readonly string[]): boolean {
  return permissions.includes("roles.manage");
}

/** Which transitions to offer for a given status. */
export function availableActions(
  status: string,
  permissions: readonly string[],
): Array<"approve" | "suspend" | "reinstate"> {
  const actions: Array<"approve" | "suspend" | "reinstate"> = [];
  if (status === "pending" && canApprove(permissions)) actions.push("approve");
  if (status === "active" && canSuspend(permissions)) actions.push("suspend");
  if (status === "suspended" && canSuspend(permissions)) actions.push("reinstate");
  return actions;
}

/** Human copy for an API error code; never echoes provider/database detail. */
export function errorMessage(code: string | undefined, fallback: string): string {
  const messages: Record<string, string> = {
    invalid_request: "Some fields are not valid. Check the form and try again.",
    invalid_json: "The request could not be read. Please try again.",
    unauthenticated: "Your session has expired. Sign in again.",
    forbidden: "You don't have permission to do that in this club.",
    not_found: "That membership could not be found in this club.",
    duplicate_membership: "That account is already in this club. Open the member and use Roles to add or change roles.",
    user_not_found:
      "No account uses that email address. Ask them to register first — invites aren't sent from here.",
    invalid_transition: "The membership changed since you opened it. Reload and try again.",
    protected_role: "Club Owner cannot be granted or revoked through this screen.",
    invalid_role: "One or more roles are not available in this club.",
    self_edit_forbidden: "You cannot change roles on your own membership.",
    invalid_membershipNumber: "Membership numbers are generated by the server.",
  };
  return (code && messages[code]) || fallback;
}

export function paginationLabel(page: number, totalPages: number, total: number): string {
  if (total === 0) return "0 members";
  return `Page ${page} of ${Math.max(1, totalPages)} · ${total} members`;
}
