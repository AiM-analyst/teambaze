import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import {
  clubMemberships,
  clubs,
  membershipRoles,
  playerProfiles,
  roles,
  users,
  type ClubMembership,
} from "./schema/index.js";
import type { Db } from "./client.js";
import { writeAuditLog, type AuditDb } from "./audit.js";
import { checkRoleCompatibility, isJunior, type RoleConflict } from "./role-rules.js";

/**
 * Membership write operations — the data layer behind
 *   POST  /api/clubs/:clubId/members
 *   POST  /api/clubs/:clubId/members/:membershipId/{approve,suspend,reinstate}
 *   PATCH /api/clubs/:clubId/members/:membershipId/roles
 *
 * Every function here:
 * - receives the AUTHORISED clubId (routes never pass a client-supplied one)
 * - scopes every statement to that club
 * - runs inside one transaction, with the audit row in the same transaction
 * - returns a discriminant rather than throwing, so the route owns HTTP
 *
 * Concurrency: creation serialises per club with a transaction advisory
 * lock (needed because only ACTIVE memberships have a partial unique
 * index — two pending rows are legal to the DB). Status transitions are
 * single conditional UPDATEs, so a concurrent second request matches no row
 * and is reported as an invalid transition instead of corrupting state.
 */

export const MEMBERSHIP_STATUS_VALUES = [
  "pending",
  "active",
  "rejected",
  "suspended",
  "inactive",
] as const;
export type MembershipStatusValue = (typeof MEMBERSHIP_STATUS_VALUES)[number];

export const MEMBERSHIP_TYPE_VALUES = [
  "player",
  "parent",
  "staff",
  "fan",
  "general",
] as const;
export type MembershipTypeValue = (typeof MEMBERSHIP_TYPE_VALUES)[number];

/** Roles that may never be granted or revoked through the member API. */
export const PROTECTED_CLUB_ROLES: readonly string[] = ["club_owner"];

/** Active membership states that block a second application. */
const BLOCKING_STATUSES: readonly MembershipStatusValue[] = ["active", "pending", "suspended"];

interface RequestMeta {
  ipAddress?: string | null;
  userAgent?: string | null;
}

export type MembershipWriteResult =
  | { ok: true; membership: ClubMembership }
  | { ok: false; code: "not_found" }
  | {
      ok: false;
      code: "duplicate";
      existingMembershipId: string;
      existingStatus: MembershipStatusValue;
    }
  | { ok: false; code: "invalid_transition"; currentStatus: MembershipStatusValue };

export type RolesWriteResult =
  | { ok: true; roles: string[] }
  | { ok: false; code: "not_found" }
  | { ok: false; code: "self_edit" }
  | { ok: false; code: "invalid_role"; roles: string[] }
  | { ok: false; code: "protected_role"; roles: string[] }
  | { ok: false; code: "role_conflict"; conflicts: RoleConflict[] };

/* ------------------------------------------------------------------ */
/* Membership numbers                                                  */
/* ------------------------------------------------------------------ */

/** Derive the human prefix from a club slug: "apex-cc" → "APEX". */
export function membershipPrefix(slug: string): string {
  const cleaned = slug
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "")
    .slice(0, 12);
  return cleaned.length > 0 ? cleaned : "MEM";
}

/** Format a sequence number: ("APEX", 7) → "APEX-0007". */
export function formatMembershipNumber(prefix: string, sequence: number): string {
  return `${prefix}-${String(sequence).padStart(4, "0")}`;
}

/**
 * Highest numeric suffix already used for this prefix, or 0.
 * Parsed in SQL so a club with thousands of members is one aggregate row,
 * not a full scan of numbers into the app.
 */
async function highestNumber(db: AuditDb, clubId: string, prefix: string): Promise<number> {
  const rows = (await db.execute(sql`
    SELECT MAX((substring(membership_number from '[0-9]+$'))::int) AS max
    FROM club_memberships
    WHERE club_id = ${clubId}
      AND membership_number LIKE ${`${prefix}-%`}
  `)) as unknown as Array<{ max: number | null }>;
  const max = rows[0]?.max ?? null;
  return typeof max === "number" && Number.isFinite(max) ? max : 0;
}

/* ------------------------------------------------------------------ */
/* Creation                                                            */
/* ------------------------------------------------------------------ */

export async function createMembership(
  db: Db,
  opts: {
    clubId: string;
    userId: string;
    /** Omitted → the column default ("general") applies. */
    membershipType?: MembershipTypeValue;
    actorUserId: string;
  } & RequestMeta,
): Promise<MembershipWriteResult> {
  return db.transaction(async (tx) => {
    // Serialise creation per club. hashtext() is stable within a database
    // and the lock is released at COMMIT/ROLLBACK, so a crash cannot wedge
    // the club. (Only ACTIVE is DB-unique; pending duplicates need this.)
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${opts.clubId}))`);

    const [club] = await tx
      .select({ slug: clubs.slug })
      .from(clubs)
      .where(eq(clubs.id, opts.clubId));
    if (!club) return { ok: false, code: "not_found" } as const;

    const [existing] = await tx
      .select({
        id: clubMemberships.id,
        status: clubMemberships.membershipStatus,
      })
      .from(clubMemberships)
      .where(
        and(
          eq(clubMemberships.clubId, opts.clubId),
          eq(clubMemberships.userId, opts.userId),
          inArray(clubMemberships.membershipStatus, [...BLOCKING_STATUSES]),
        ),
      )
      .limit(1);
    if (existing) {
      return {
        ok: false,
        code: "duplicate",
        existingMembershipId: existing.id,
        existingStatus: existing.status,
      } as const;
    }

    const prefix = membershipPrefix(club.slug);
    const next = (await highestNumber(tx, opts.clubId, prefix)) + 1;
    const membershipNumber = formatMembershipNumber(prefix, next);

    const [created] = await tx
      .insert(clubMemberships)
      .values({
        clubId: opts.clubId,
        userId: opts.userId,
        membershipStatus: "pending",
        membershipType: opts.membershipType,
        membershipNumber,
      })
      .returning();

    await writeAuditLog(tx, {
      actorUserId: opts.actorUserId,
      clubId: opts.clubId,
      action: "member.created",
      resourceType: "club_membership",
      resourceId: created.id,
      oldValues: null,
      newValues: {
        status: created.membershipStatus,
        type: created.membershipType,
        membershipNumber: created.membershipNumber,
        userId: created.userId,
      },
      metadata: {},
      ipAddress: opts.ipAddress,
      userAgent: opts.userAgent,
    });

    return { ok: true, membership: created } as const;
  });
}

/* ------------------------------------------------------------------ */
/* Transitions                                                         */
/* ------------------------------------------------------------------ */

type TransitionSpec = {
  from: MembershipStatusValue;
  to: MembershipStatusValue;
  action: string;
  extraSet: () => Record<string, unknown>;
  metadata?: Record<string, unknown>;
};

async function transition(
  db: Db,
  opts: { clubId: string; membershipId: string; actorUserId: string; reason?: string | null } & RequestMeta,
  spec: TransitionSpec,
): Promise<MembershipWriteResult> {
  return db.transaction(async (tx) => {
    // Single conditional UPDATE: exactly one concurrent caller can match
    // the expected status. The loser sees no row and re-reads to report a
    // conflict (or 404 if the id is not in this club at all).
    const [updated] = await tx
      .update(clubMemberships)
      .set({
        membershipStatus: spec.to,
        updatedAt: new Date(),
        ...spec.extraSet(),
      } as never)
      .where(
        and(
          eq(clubMemberships.id, opts.membershipId),
          eq(clubMemberships.clubId, opts.clubId),
          eq(clubMemberships.membershipStatus, spec.from),
        ),
      )
      .returning();

    if (!updated) {
      const [current] = await tx
        .select({ status: clubMemberships.membershipStatus })
        .from(clubMemberships)
        .where(
          and(
            eq(clubMemberships.id, opts.membershipId),
            eq(clubMemberships.clubId, opts.clubId),
          ),
        )
        .limit(1);
      if (!current) return { ok: false, code: "not_found" } as const;
      return {
        ok: false,
        code: "invalid_transition",
        currentStatus: current.status,
      } as const;
    }

    const reason = typeof opts.reason === "string" ? opts.reason : null;
    await writeAuditLog(tx, {
      actorUserId: opts.actorUserId,
      clubId: opts.clubId,
      action: spec.action,
      resourceType: "club_membership",
      resourceId: updated.id,
      oldValues: { status: spec.from },
      newValues: { status: spec.to },
      metadata: { ...(spec.metadata ?? {}), ...(reason ? { reason } : {}) },
      ipAddress: opts.ipAddress,
      userAgent: opts.userAgent,
    });

    return { ok: true, membership: updated } as const;
  });
}

export async function approveMembership(
  db: Db,
  opts: { clubId: string; membershipId: string; actorUserId: string } & RequestMeta,
): Promise<MembershipWriteResult> {
  const now = new Date();
  return transition(db, opts, {
    from: "pending",
    to: "active",
    action: "member.approved",
    extraSet: () => ({
      approvedAt: now,
      approvedBy: opts.actorUserId,
      // First approval stamps the join date; re-approval cannot happen.
      joinedAt: sql`COALESCE(${clubMemberships.joinedAt}, ${now.toISOString()}::timestamptz)` as unknown as Date,
    }),
  });
}

export async function suspendMembership(
  db: Db,
  opts: {
    clubId: string;
    membershipId: string;
    actorUserId: string;
    reason?: string | null;
  } & RequestMeta,
): Promise<MembershipWriteResult> {
  return transition(db, opts, {
    from: "active",
    to: "suspended",
    action: "member.suspended",
    extraSet: () => ({}),
  });
}

export async function reinstateMembership(
  db: Db,
  opts: { clubId: string; membershipId: string; actorUserId: string } & RequestMeta,
): Promise<MembershipWriteResult> {
  const now = new Date();
  return transition(db, opts, {
    from: "suspended",
    to: "active",
    action: "member.reinstated",
    extraSet: () => ({
      // Roles are deliberately untouched — suspension never revoked them,
      // so there is nothing to restore, and an explicit revoke persists.
      joinedAt: sql`COALESCE(${clubMemberships.joinedAt}, ${now.toISOString()}::timestamptz)` as unknown as Date,
    }),
  });
}

/* ------------------------------------------------------------------ */
/* Roles                                                               */
/* ------------------------------------------------------------------ */

export async function setMembershipRoles(
  db: Db,
  opts: {
    clubId: string;
    membershipId: string;
    /** The caller's OWN membership id — used to block self-edits. */
    actorMembershipId: string;
    actorUserId: string;
    grant: string[];
    revoke: string[];
  } & RequestMeta,
): Promise<RolesWriteResult> {
  return db.transaction(async (tx) => {
    const [membership] = await tx
      .select({ id: clubMemberships.id, userId: clubMemberships.userId })
      .from(clubMemberships)
      .where(
        and(
          eq(clubMemberships.id, opts.membershipId),
          eq(clubMemberships.clubId, opts.clubId),
        ),
      )
      .limit(1);
    if (!membership) return { ok: false, code: "not_found" } as const;

    // Blocks self-escalation and self-lockout. Promoting yourself is a
    // privilege change no endpoint should perform on its own actor.
    if (membership.id === opts.actorMembershipId) {
      return { ok: false, code: "self_edit" } as const;
    }

    const requested = [...new Set([...opts.grant, ...opts.revoke])];
    const roleRows = requested.length
      ? await tx
          .select({ id: roles.id, key: roles.key, scope: roles.scope })
          .from(roles)
          .where(inArray(roles.key, requested))
      : [];
    const byKey = new Map(roleRows.map((r) => [r.key, r]));

    const unknown = requested.filter((key) => !byKey.has(key));
    const platformScoped = requested.filter((key) => byKey.get(key)?.scope === "platform");
    if (unknown.length > 0 || platformScoped.length > 0) {
      return {
        ok: false,
        code: "invalid_role",
        roles: [...unknown, ...platformScoped],
      } as const;
    }

    const protectedRequests = requested.filter((key) => PROTECTED_CLUB_ROLES.includes(key));
    if (protectedRequests.length > 0) {
      return { ok: false, code: "protected_role", roles: protectedRequests } as const;
    }

    const before = await tx
      .select({ key: roles.key })
      .from(membershipRoles)
      .innerJoin(roles, eq(roles.id, membershipRoles.roleId))
      .where(eq(membershipRoles.membershipId, membership.id));

    // Safeguarding: a junior member may hold participant roles but never a
    // staff role. Checked against the RESULTING set, so a grant that would
    // create the conflict is refused before anything is written.
    const [profile] = await tx
      .select({ dateOfBirth: playerProfiles.dateOfBirth })
      .from(playerProfiles)
      .where(
        and(
          eq(playerProfiles.clubId, opts.clubId),
          eq(playerProfiles.userId, membership.userId),
        ),
      )
      .limit(1);
    const junior = isJunior(profile?.dateOfBirth ? new Date(profile.dateOfBirth) : null);
    const resultingRoles = [
      ...new Set([
        ...before.map((r) => r.key).filter((key) => !opts.revoke.includes(key)),
        ...opts.grant,
      ]),
    ];
    const compatibility = checkRoleCompatibility({ roles: resultingRoles, junior });
    if (!compatibility.ok) {
      return { ok: false, code: "role_conflict", conflicts: compatibility.conflicts } as const;
    }

 if (opts.grant.length > 0) {
      await tx
        .insert(membershipRoles)
        .values(
          opts.grant.map((key) => ({
            membershipId: membership.id,
            roleId: byKey.get(key)!.id,
            grantedBy: opts.actorUserId,
          })),
        )
        .onConflictDoNothing();
    }

    if (opts.revoke.length > 0) {
      await tx
        .delete(membershipRoles)
        .where(
          and(
            eq(membershipRoles.membershipId, membership.id),
            inArray(
              membershipRoles.roleId,
              opts.revoke.map((key) => byKey.get(key)!.id),
            ),
          ),
        );
    }

    const after = await tx
      .select({ key: roles.key })
      .from(membershipRoles)
      .innerJoin(roles, eq(roles.id, membershipRoles.roleId))
      .where(eq(membershipRoles.membershipId, membership.id));

    const beforeKeys = before.map((r) => r.key).sort();
    const afterKeys = after.map((r) => r.key).sort();

    await writeAuditLog(tx, {
      actorUserId: opts.actorUserId,
      clubId: opts.clubId,
      action: "member.roles.changed",
      resourceType: "club_membership",
      resourceId: membership.id,
      oldValues: { roles: beforeKeys },
      newValues: { roles: afterKeys },
      metadata: { grant: opts.grant, revoke: opts.revoke },
      ipAddress: opts.ipAddress,
      userAgent: opts.userAgent,
    });

    return { ok: true, roles: afterKeys } as const;
  });
}

/* ------------------------------------------------------------------ */
/* Response loader                                                     */
/* ------------------------------------------------------------------ */

export interface MemberRecord {
  membership: ClubMembership;
  user: {
    id: string;
    displayName: string | null;
    firstName: string | null;
    lastName: string | null;
    profileImageUrl: string | null;
    email: string;
  };
  roles: string[];
  /** True when the member is under 18 (from their player profile). */
  junior: boolean;
}

/**
 * Load one membership with its user and role keys — the shape the members
 * routes serialise. Scoped by club; returns null for another club's id.
 */
export async function getMemberRecord(
  db: Db,
  clubId: string,
  membershipId: string,
): Promise<MemberRecord | null> {
  const [row] = await db
    .select({
      membership: clubMemberships,
      user: {
        id: users.id,
        displayName: users.displayName,
        firstName: users.firstName,
        lastName: users.lastName,
        profileImageUrl: users.profileImageUrl,
        email: users.email,
      },
    })
    .from(clubMemberships)
    .innerJoin(users, eq(users.id, clubMemberships.userId))
    .where(
      and(
        eq(clubMemberships.id, membershipId),
        eq(clubMemberships.clubId, clubId),
        isNull(users.deletedAt),
      ),
    )
    .limit(1);
  if (!row) return null;

  const roleRows = await db
    .select({ key: roles.key })
    .from(membershipRoles)
    .innerJoin(roles, eq(roles.id, membershipRoles.roleId))
    .where(eq(membershipRoles.membershipId, membershipId));

  const [profile] = await db
    .select({ dateOfBirth: playerProfiles.dateOfBirth })
    .from(playerProfiles)
    .where(
      and(
        eq(playerProfiles.clubId, clubId),
        eq(playerProfiles.userId, row.user.id),
      ),
    )
    .limit(1);

  return {
    membership: row.membership,
    user: row.user,
    roles: roleRows.map((r) => r.key),
    junior: isJunior(profile?.dateOfBirth ? new Date(profile.dateOfBirth) : null),
  };
}

/** Find a user by email for membership creation. */
export async function findUserByEmail(db: Db, normalizedEmail: string) {
  const [row] = await db
    .select({
      id: users.id,
      email: users.email,
      displayName: users.displayName,
    })
    .from(users)
    .where(and(eq(users.normalizedEmail, normalizedEmail), isNull(users.deletedAt)))
    .limit(1);
  return row ?? null;
}
