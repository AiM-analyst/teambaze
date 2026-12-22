/**
 * GET /api/clubs/:clubId/members/:membershipId — single membership.
 *
 * Authorization contract (enforced by withClubAccess → requireClubAccess):
 * 1. authenticated user (401 otherwise)
 * 2. ACTIVE membership in :clubId (403 otherwise)
 * 3. `members.view` (403 otherwise; a deny override wins over any grant)
 *
 * Tenant scoping: the lookup filters on BOTH the authorised clubId and the
 * membershipId. A membership id belonging to another club therefore matches
 * nothing and returns 404 — identical to an id that does not exist, so the
 * endpoint cannot be used to probe other clubs' membership ids.
 *
 * PII: same rule as the list — the member's email is returned only to
 * callers holding members.create / approve / suspend. See lib/club-members.ts.
 */
import { and, eq, isNull } from "drizzle-orm";
import { clubMemberships, clubs, getDb, membershipRoles, roles, users, writeAuditLog } from "@teambaze/database";
import { withClubAccess } from "../../../../../../lib/club-route";
import {
  canSeeMemberEmail,
  isMembershipId,
  serialiseMember,
  type MemberRowInput,
} from "../../../../../../lib/club-members";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: { clubId: string; membershipId: string };
}

export async function GET(_req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["members.view"], async ({ clubId, access }) => {
    if (!isMembershipId(params.membershipId)) {
      return Response.json(
        {
          error: "invalid_request",
          message: "Membership id must be a UUID.",
          fields: [{ field: "membershipId", message: "Membership id must be a UUID." }],
        },
        { status: 400 },
      );
    }

    const db = getDb();
    const [row] = await db
      .select({
        membership: {
          id: clubMemberships.id,
          membershipNumber: clubMemberships.membershipNumber,
          membershipStatus: clubMemberships.membershipStatus,
          membershipType: clubMemberships.membershipType,
          joinedAt: clubMemberships.joinedAt,
          approvedAt: clubMemberships.approvedAt,
          createdAt: clubMemberships.createdAt,
        },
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
      // BOTH predicates matter: dropping clubId would leak cross-tenant rows.
      .where(
        and(
          eq(clubMemberships.id, params.membershipId),
          eq(clubMemberships.clubId, clubId),
          isNull(users.deletedAt),
        ),
      )
      .limit(1);

    if (!row) {
      return Response.json(
        { error: "not_found", message: "Member not found." },
        { status: 404 },
      );
    }

    const roleRows = await db
      .select({ key: roles.key })
      .from(membershipRoles)
      .innerJoin(roles, eq(roles.id, membershipRoles.roleId))
      .where(eq(membershipRoles.membershipId, row.membership.id));

    const canSeeEmail = canSeeMemberEmail(access.permissions);
    return Response.json({
      ok: true,
      clubId,
      member: serialiseMember(
        {
          membership: row.membership as MemberRowInput["membership"],
          user: row.user,
          roles: roleRows.map((r) => r.key),
        },
        canSeeEmail,
      ),
    });
  });
}

/** Remove a person from this club without deleting their TeamBaze account. */
export async function DELETE(_req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["members.suspend"], async ({ clubId, user }) => {
    if (!isMembershipId(params.membershipId)) {
      return Response.json({ error: "invalid_request", message: "Membership id must be a UUID." }, { status: 400 });
    }
    const db = getDb();
    const [target] = await db
      .select({ membership: clubMemberships, userId: users.id })
      .from(clubMemberships)
      .innerJoin(users, eq(users.id, clubMemberships.userId))
      .where(and(eq(clubMemberships.id, params.membershipId), eq(clubMemberships.clubId, clubId), isNull(users.deletedAt)))
      .limit(1);
    if (!target) return Response.json({ error: "not_found", message: "Member not found." }, { status: 404 });
    if (target.userId === user.id) return Response.json({ error: "invalid_request", message: "You cannot remove yourself from the active club." }, { status: 400 });
    // The club owner is protected by the ownerUserId column; do not remove the account that owns the tenant.
    const [club] = await db.select({ ownerUserId: clubs.ownerUserId }).from(clubs).where(eq(clubs.id, clubId)).limit(1);
    if (club?.ownerUserId === target.userId) return Response.json({ error: "protected_member", message: "The club owner cannot be removed." }, { status: 409 });
    await db.transaction(async (tx) => {
      await tx.update(clubMemberships).set({ membershipStatus: "inactive", updatedAt: new Date() }).where(and(eq(clubMemberships.id, params.membershipId), eq(clubMemberships.clubId, clubId)));
      await writeAuditLog(tx, { actorUserId: user.id, clubId, action: "member.removed", resourceType: "club_membership", resourceId: params.membershipId, oldValues: { membershipStatus: target.membership.membershipStatus }, newValues: { membershipStatus: "inactive" } });
    });
    return Response.json({ ok: true, membershipId: params.membershipId });
  });
}
