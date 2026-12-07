import { and, eq, inArray, notInArray } from "drizzle-orm";
import {
  membershipRoles,
  permissionOverrides,
  permissions,
  platformAdmins,
  rolePermissions,
  roles,
} from "./schema/index.js";
import type { Db } from "./client.js";
import { requireActiveMembership } from "./tenant.js";
import { PROTECTED_CLUB_ROLES } from "./member-management.js";

/**
 * Permission resolution — the authorization counterpart to authentication.
 *
 * Effective permissions for a club membership resolve as:
 * 1. grants from all roles attached via membership_roles → role_permissions
 * 2. explicit per-membership grants (permission_overrides.allowed = true)
 * 3. MINUS explicit per-membership denies (allowed = false) — deny wins
 *
 * Platform admins (platform_admins table) are orthogonal: they hold
 * platform-wide access and must NOT be confused with club roles. Club
 * admins cannot acquire platform privileges through any club-scoped path.
 */

/** All effective permission keys for a membership (deny-wins applied). */
export async function resolvePermissions(
  db: Db,
  membershipId: string,
): Promise<Set<string>> {
  const attached = await db
    .select({ roleId: membershipRoles.roleId })
    .from(membershipRoles)
    .where(eq(membershipRoles.membershipId, membershipId));

  const granted = new Set<string>();
  if (attached.length > 0) {
    const roleIds = attached.map((a) => a.roleId);
    const rows = await db
      .select({ key: permissions.key })
      .from(rolePermissions)
      .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
      .where(inArray(rolePermissions.roleId, roleIds));
    for (const r of rows) granted.add(r.key);
  }

  const overrides = await db
    .select({ key: permissions.key, allowed: permissionOverrides.allowed })
    .from(permissionOverrides)
    .innerJoin(permissions, eq(permissionOverrides.permissionId, permissions.id))
    .where(eq(permissionOverrides.membershipId, membershipId));

  for (const o of overrides) {
    if (o.allowed) granted.add(o.key);
    else granted.delete(o.key);
  }
  return granted;
}

/** Non-throwing check: does this membership hold `permission`? */
export async function hasPermission(
  db: Db,
  membershipId: string,
  permission: string,
): Promise<boolean> {
  const perms = await resolvePermissions(db, membershipId);
  return perms.has(permission);
}

/**
 * Authorize a club-scoped action. Verifies ACTIVE membership first
 * (tenant check), then the required permission. Throws on either failure.
 * Never trust a client-supplied clubId without this check.
 */
export async function requirePermission(
  db: Db,
  ctx: { userId: string; clubId: string },
  permission: string,
): Promise<void> {
  const membership = await requireActiveMembership(db, ctx);
  const ok = await hasPermission(db, membership.id, permission);
  if (!ok) {
    throw new Error(`Access denied: missing permission "${permission}".`);
  }
}

/** Role keys attached to a membership (for UI gating; re-check on mutation). */
export async function getMembershipRoles(
  db: Db,
  membershipId: string,
): Promise<string[]> {
  const rows = await db
    .select({ key: roles.key })
    .from(membershipRoles)
    .innerJoin(roles, eq(membershipRoles.roleId, roles.id))
    .where(eq(membershipRoles.membershipId, membershipId));
  return rows.map((r) => r.key);
}

/** Platform-wide admin check — separate from all club roles. */
export async function isPlatformAdmin(
  db: Db,
  userId: string,
): Promise<boolean> {
  const rows = await db
    .select({ id: platformAdmins.id })
    .from(platformAdmins)
    .where(eq(platformAdmins.userId, userId))
    .limit(1);
  return rows.length > 0;
}

/**
 * Attach a club-scoped role to a membership. Guards against privilege
 * escalation: platform-scoped roles can never be attached via this path,
 * and callers must have verified the granter holds roles.manage.
 */
export async function grantRole(
  db: Db,
  membershipId: string,
  roleKey: string,
  grantedBy?: string,
): Promise<void> {
  const [role] = await db
    .select()
    .from(roles)
    .where(and(eq(roles.key, roleKey), eq(roles.scope, "club")))
    .limit(1);
  if (!role) {
    throw new Error(
      `Cannot grant role "${roleKey}": not a club-scoped role.`,
    );
  }
  await db
    .insert(membershipRoles)
    .values({ membershipId, roleId: role.id, grantedBy })
    .onConflictDoNothing();
}

/**
 * Roles that may be offered in the club admin's role picker. Platform-scoped
 * roles are never assignable, and the protected owner role is excluded here
 * so the UI cannot present a choice the write endpoint would refuse.
 * The write endpoint remains authoritative — this is catalogue data only.
 */
/** Platform role keys are never club-assignable, even if a row is mis-scoped. */
const NON_ASSIGNABLE_ROLE_KEYS = [...PROTECTED_CLUB_ROLES, "platform_admin"];

export async function listAssignableClubRoles(
  db: Db,
): Promise<Array<{ key: string; name: string; scope: string }>> {
  return db
    .select({ key: roles.key, name: roles.name, scope: roles.scope })
    .from(roles)
    .where(and(eq(roles.scope, "club"), notInArray(roles.key, NON_ASSIGNABLE_ROLE_KEYS)))
    .orderBy(roles.key);
}
