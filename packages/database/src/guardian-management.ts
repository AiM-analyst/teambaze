/**
 * Parent/guardian links — Club Admin side only.
 *
 * A club administrator links an existing parent account to an existing child
 * account inside their own club. Links are never deleted: revoking sets
 * verification_status = 'revoked' so the history of who could see a child's
 * data stays auditable. The parent must be active; a newly added child may be
 * pending so an administrator can pre-link a guardian before approval.
 */
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { clubMemberships, parentGuardianRelationships, users } from "./schema/index.js";
import type { Db } from "./client.js";
import { writeAuditLog } from "./audit.js";

export const GUARDIAN_STATUS_VALUES = ["pending", "verified", "rejected", "revoked"] as const;
export type GuardianStatusValue = (typeof GUARDIAN_STATUS_VALUES)[number];

export interface GuardianLink {
  id: string;
  parentUserId: string;
  parentName: string;
  parentEmail: string;
  childUserId: string;
  childName: string;
  childEmail: string;
  relationshipType: string;
  verificationStatus: GuardianStatusValue;
  verifiedAt: Date | null;
  createdAt: Date;
}

export async function listGuardianLinks(db: Db, clubId: string): Promise<GuardianLink[]> {
  const rows = await db.execute(sql`
    SELECT g.id, g.parent_user_id, g.child_user_id, g.relationship_type,
           g.verification_status, g.verified_at, g.created_at,
           coalesce(nullif(trim(coalesce(pu.display_name, concat_ws(' ', pu.first_name, pu.last_name), '')), ''), pu.email) AS parent_name,
           pu.email AS parent_email,
           coalesce(nullif(trim(coalesce(cu.display_name, concat_ws(' ', cu.first_name, cu.last_name), '')), ''), cu.email) AS child_name,
           cu.email AS child_email
    FROM parent_guardian_relationships g
    JOIN users pu ON pu.id = g.parent_user_id
    JOIN users cu ON cu.id = g.child_user_id
    WHERE g.club_id = ${clubId}
    ORDER BY g.created_at DESC
    LIMIT 500
  `);
  return (rows as unknown as Array<Record<string, unknown>>).map((row) => ({
    id: String(row.id),
    parentUserId: String(row.parent_user_id),
    parentName: String(row.parent_name),
    parentEmail: String(row.parent_email),
    childUserId: String(row.child_user_id),
    childName: String(row.child_name),
    childEmail: String(row.child_email),
    relationshipType: String(row.relationship_type),
    verificationStatus: String(row.verification_status) as GuardianStatusValue,
    verifiedAt: row.verified_at ? new Date(String(row.verified_at)) : null,
    createdAt: new Date(String(row.created_at)),
  }));
}

export type GuardianWriteResult =
  | { ok: true; linkId: string }
  | { ok: false; code: "not_a_club_member" | "same_person" | "duplicate" | "not_found" };

async function isClubMember(
  db: Db,
  clubId: string,
  userId: string,
  statuses: readonly string[],
): Promise<boolean> {
  const [row] = await db
    .select({ id: clubMemberships.id })
    .from(clubMemberships)
    .where(
      and(
        eq(clubMemberships.clubId, clubId),
        eq(clubMemberships.userId, userId),
        inArray(clubMemberships.membershipStatus, statuses as ["active", "pending"]),
      ),
    )
    .limit(1);
  return Boolean(row);
}

export async function linkGuardian(
  db: Db,
  opts: {
    clubId: string;
    actorUserId: string;
    parentUserId: string;
    childUserId: string;
    relationshipType?: string;
    verify?: boolean;
  },
): Promise<GuardianWriteResult> {
  if (opts.parentUserId === opts.childUserId) return { ok: false, code: "same_person" };
  if (!(await isClubMember(db, opts.clubId, opts.parentUserId, ["active"]))) {
    return { ok: false, code: "not_a_club_member" };
  }
  if (!(await isClubMember(db, opts.clubId, opts.childUserId, ["active", "pending"]))) {
    return { ok: false, code: "not_a_club_member" };
  }

  const [existing] = await db
    .select({ id: parentGuardianRelationships.id, status: parentGuardianRelationships.verificationStatus })
    .from(parentGuardianRelationships)
    .where(
      and(
        eq(parentGuardianRelationships.clubId, opts.clubId),
        eq(parentGuardianRelationships.parentUserId, opts.parentUserId),
        eq(parentGuardianRelationships.childUserId, opts.childUserId),
      ),
    )
    .limit(1);

  return db.transaction(async (tx) => {
    // A guardian link is also the source of truth for the parent's club tag.
    // Keep the membership type in sync inside the same transaction so the
    // directory immediately identifies this account as a Parent.
    const [parentMembership] = await tx
      .select({ id: clubMemberships.id, membershipType: clubMemberships.membershipType })
      .from(clubMemberships)
      .where(
        and(
          eq(clubMemberships.clubId, opts.clubId),
          eq(clubMemberships.userId, opts.parentUserId),
          eq(clubMemberships.membershipStatus, "active"),
        ),
      )
      .limit(1);
    if (!parentMembership) return { ok: false, code: "not_a_club_member" } as const;
    if (parentMembership.membershipType !== "parent") {
      await tx
        .update(clubMemberships)
        .set({ membershipType: "parent", updatedAt: new Date() })
        .where(eq(clubMemberships.id, parentMembership.id));
      await writeAuditLog(tx, {
        actorUserId: opts.actorUserId,
        clubId: opts.clubId,
        action: "member.parent_tagged",
        resourceType: "club_membership",
        resourceId: parentMembership.id,
        oldValues: { membershipType: parentMembership.membershipType },
        newValues: { membershipType: "parent", source: "guardian_link" },
      });
    }

    if (existing) {
      if (existing.status === "revoked" || existing.status === "rejected") {
        // Re-linking a previously revoked pair reopens the same row.
        await tx
          .update(parentGuardianRelationships)
          .set({
            verificationStatus: opts.verify ? "verified" : "pending",
            verifiedAt: opts.verify ? new Date() : null,
            verifiedBy: opts.verify ? opts.actorUserId : null,
          })
          .where(eq(parentGuardianRelationships.id, existing.id));
        await writeAuditLog(tx, {
          actorUserId: opts.actorUserId,
          clubId: opts.clubId,
          action: "guardian.relinked",
          resourceType: "guardian_link",
          resourceId: existing.id,
          newValues: { parentUserId: opts.parentUserId, childUserId: opts.childUserId },
        });
        return { ok: true, linkId: existing.id } as const;
      }
      return { ok: false, code: "duplicate" } as const;
    }

    const [created] = await tx
      .insert(parentGuardianRelationships)
      .values({
        clubId: opts.clubId,
        parentUserId: opts.parentUserId,
        childUserId: opts.childUserId,
        relationshipType: opts.relationshipType ?? "parent",
        verificationStatus: opts.verify ? "verified" : "pending",
        verifiedAt: opts.verify ? new Date() : null,
        verifiedBy: opts.verify ? opts.actorUserId : null,
      })
      .returning({ id: parentGuardianRelationships.id });

    await writeAuditLog(tx, {
      actorUserId: opts.actorUserId,
      clubId: opts.clubId,
      action: "guardian.linked",
      resourceType: "guardian_link",
      resourceId: created.id,
      newValues: {
        parentUserId: opts.parentUserId,
        childUserId: opts.childUserId,
        verified: Boolean(opts.verify),
      },
    });
    return { ok: true, linkId: created.id } as const;
  });
}

/** Revoke a link. The row is kept; access is withdrawn by status. */
export async function revokeGuardianLink(
  db: Db,
  opts: { clubId: string; linkId: string; actorUserId: string },
): Promise<{ ok: boolean }> {
  return db.transaction(async (tx) => {
    const updated = await tx
      .update(parentGuardianRelationships)
      .set({ verificationStatus: "revoked", verifiedAt: null, verifiedBy: null })
      .where(
        and(
          eq(parentGuardianRelationships.id, opts.linkId),
          eq(parentGuardianRelationships.clubId, opts.clubId),
        ),
      )
      .returning({ id: parentGuardianRelationships.id });
    if (updated.length === 0) return { ok: false };
    await writeAuditLog(tx, {
      actorUserId: opts.actorUserId,
      clubId: opts.clubId,
      action: "guardian.revoked",
      resourceType: "guardian_link",
      resourceId: opts.linkId,
    });
    return { ok: true };
  });
}

/** Children linked to one parent (used by the member detail panel). */
export async function listChildrenForParent(
  db: Db,
  clubId: string,
  parentUserId: string,
): Promise<Array<{ childUserId: string; name: string; status: GuardianStatusValue }>> {
  const rows = await db
    .select({
      childUserId: parentGuardianRelationships.childUserId,
      status: parentGuardianRelationships.verificationStatus,
      displayName: users.displayName,
      firstName: users.firstName,
      lastName: users.lastName,
      email: users.email,
    })
    .from(parentGuardianRelationships)
    .innerJoin(users, eq(users.id, parentGuardianRelationships.childUserId))
    .innerJoin(
      clubMemberships,
      and(
        eq(clubMemberships.userId, parentGuardianRelationships.childUserId),
        eq(clubMemberships.clubId, clubId),
      ),
    )
    .where(
      and(
        eq(parentGuardianRelationships.clubId, clubId),
        eq(parentGuardianRelationships.parentUserId, parentUserId),
        eq(parentGuardianRelationships.verificationStatus, "verified"),
        eq(clubMemberships.membershipStatus, "active"),
      ),
    )
    .orderBy(asc(users.lastName));
  return rows.map((row) => ({
    childUserId: row.childUserId,
    name:
      row.displayName?.trim() ||
      [row.firstName, row.lastName].filter(Boolean).join(" ").trim() ||
      row.email,
    status: row.status as GuardianStatusValue,
  }));
}
