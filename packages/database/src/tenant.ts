import { and, eq } from "drizzle-orm";
import { clubMemberships } from "./schema/index.js";
import type { Db } from "./client.js";

/**
 * Tenant-context helpers.
 *
 * TeamBaze is one shared SaaS app with many club tenants. Every protected
 * operation must resolve, in order:
 *   1. authenticated user
 *   2. active club (from verified app context — NEVER trust a raw
 *      client-supplied clubId without a membership check)
 *   3. the user's membership in that club
 *   4. the permissions required for the action
 *
 * These helpers cover steps 2–3 at the data layer. Step 4 (RBAC) lives in
 * @teambaze/permissions, which queries membership_roles / role_permissions.
 *
 * Row-Level Security is intentionally NOT enabled: with pooled connections,
 * transaction-scoped `app.current_club` settings can leak between requests
 * if a checkout path forgets to set/reset them. Application-level scoping
 * (every club-owned query filters by club_id after a membership check) is
 * the enforced mechanism; see docs/MULTI-TENANT-SECURITY.md.
 */

export interface TenantContext {
  userId: string;
  clubId: string;
}

export type MembershipStatus =
  | "pending"
  | "active"
  | "rejected"
  | "suspended"
  | "inactive";

/**
 * Verify that `userId` holds an ACTIVE membership in `clubId`.
 * Returns the membership row; throws otherwise. Use at the top of every
 * club-scoped server action / route handler before touching club data.
 */
export async function requireActiveMembership(
  db: Db,
  ctx: TenantContext,
): Promise<typeof clubMemberships.$inferSelect> {
  const rows = await db
    .select()
    .from(clubMemberships)
    .where(
      and(
        eq(clubMemberships.clubId, ctx.clubId),
        eq(clubMemberships.userId, ctx.userId),
        eq(clubMemberships.membershipStatus, "active"),
      ),
    )
    .limit(1);

  const membership = rows[0];
  if (!membership) {
    throw new Error(
      "Access denied: no active membership in this club.",
    );
  }
  return membership;
}

/**
 * Non-throwing variant for UI gating (server components deciding what to
 * render). Authorization must still be re-checked on mutation.
 */
export async function getActiveMembership(
  db: Db,
  ctx: TenantContext,
): Promise<typeof clubMemberships.$inferSelect | null> {
  const rows = await db
    .select()
    .from(clubMemberships)
    .where(
      and(
        eq(clubMemberships.clubId, ctx.clubId),
        eq(clubMemberships.userId, ctx.userId),
        eq(clubMemberships.membershipStatus, "active"),
      ),
    )
    .limit(1);
  return rows[0] ?? null;
}

/**
 * List every club the user actively belongs to (club switcher, etc.).
 */
export async function getUserClubIds(
  db: Db,
  userId: string,
): Promise<string[]> {
  const rows = await db
    .select({ clubId: clubMemberships.clubId })
    .from(clubMemberships)
    .where(
      and(
        eq(clubMemberships.userId, userId),
        eq(clubMemberships.membershipStatus, "active"),
      ),
    );
  return rows.map((r) => r.clubId);
}
