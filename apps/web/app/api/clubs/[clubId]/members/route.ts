/**
 * GET /api/clubs/:clubId/members — list club memberships (paginated).
 *
 * Authorization contract (enforced by withClubAccess → requireClubAccess):
 * 1. authenticated user (401 otherwise)
 * 2. ACTIVE membership in :clubId (403 otherwise — the path param is a
 *    lookup key, never proof of access)
 * 3. `members.view` (403 otherwise; a deny override wins over any grant)
 * 4. every query filtered by the AUTHORISED clubId from the handler context
 *
 * PII: member email addresses are returned only to callers that also hold a
 * management permission (members.create / approve / suspend). Everyone else
 * sees a masked address — see lib/club-members.ts.
 */
import { and, asc, count, eq, ilike, inArray, isNull, or, type SQL } from "drizzle-orm";
import {
  clubMemberships,
  createMembership,
  findUserByEmail,
  getDb,
  getMemberRecord,
  isJunior,
  linkGuardian,
  membershipRoles,
  playerProfiles,
  roles,
  users,
} from "@teambaze/database";
import { withClubAccess } from "../../../../../lib/club-route";
import {
  canSeeMemberEmail,
  escapeLike,
  parseMemberQuery,
  serialiseMember,
  type MemberRowInput,
} from "../../../../../lib/club-members";
import { parseCreateMemberBody } from "../../../../../lib/club-member-writes";
import {
  invalidFields,
  notFoundClub,
  notFoundMember,
  readJsonBody,
  requestMeta,
} from "../../../../../lib/club-write-http";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: { clubId: string };
}

export async function GET(req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["members.view"], async ({ clubId, access }) => {
    const { searchParams } = new URL(req.url);
    const parsed = parseMemberQuery(searchParams);
    if (!parsed.ok) {
      return Response.json(
        {
          error: "invalid_request",
          message: "One or more query parameters are not valid.",
          fields: parsed.errors,
        },
        { status: 400 },
      );
    }
    const { status, type, q, limit, offset } = parsed.value;

    // Scoping: club_id from the authorized context is the first filter and
    // is never derived from the query string.
    const filters: Array<SQL | undefined> = [
      eq(clubMemberships.clubId, clubId),
      isNull(users.deletedAt),
    ];
    if (status) filters.push(eq(clubMemberships.membershipStatus, status));
    if (type) filters.push(eq(clubMemberships.membershipType, type));
    if (q) {
      const pattern = `%${escapeLike(q)}%`;
      filters.push(
        or(
          ilike(users.displayName, pattern),
          ilike(users.firstName, pattern),
          ilike(users.lastName, pattern),
          ilike(users.email, pattern),
        ),
      );
    }
    const where = and(...filters);

    const db = getDb();
    const [rows, totals] = await Promise.all([
      db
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
        .where(where)
        // Stable ordering — pagination must not shuffle between pages.
        .orderBy(asc(clubMemberships.createdAt), asc(clubMemberships.id))
        .limit(limit)
        .offset(offset),
      db
        .select({ total: count() })
        .from(clubMemberships)
        .innerJoin(users, eq(users.id, clubMemberships.userId))
        .where(where),
    ]);

    // Roles for this page in one query — no per-row N+1.
    const ids = rows.map((row) => row.membership.id);
    const roleRows = ids.length
      ? await db
          .select({ membershipId: membershipRoles.membershipId, key: roles.key })
          .from(membershipRoles)
          .innerJoin(roles, eq(roles.id, membershipRoles.roleId))
          .where(inArray(membershipRoles.membershipId, ids))
      : [];

    const rolesByMembership = new Map<string, string[]>();
    for (const row of roleRows) {
      const list = rolesByMembership.get(row.membershipId) ?? [];
      list.push(row.key);
      rolesByMembership.set(row.membershipId, list);
    }

    // Junior flag for this page in one query — drives the role picker's
    // safeguarding rules without an N+1.
    const userIds = rows.map((row) => row.user.id);
    const profileRows = userIds.length
      ? await db
          .select({ userId: playerProfiles.userId, dateOfBirth: playerProfiles.dateOfBirth })
          .from(playerProfiles)
          .where(
            and(eq(playerProfiles.clubId, clubId), inArray(playerProfiles.userId, userIds)),
          )
      : [];
    const juniorByUser = new Map<string, boolean>();
    for (const profile of profileRows) {
      juniorByUser.set(
        profile.userId,
        isJunior(profile.dateOfBirth ? new Date(profile.dateOfBirth) : null),
      );
    }

    const canSeeEmail = canSeeMemberEmail(access.permissions);
    const members = rows.map((row) =>
      serialiseMember(
        {
          membership: row.membership as MemberRowInput["membership"],
          user: row.user,
          roles: rolesByMembership.get(row.membership.id) ?? [],
          junior: juniorByUser.get(row.user.id) ?? false,
        },
        canSeeEmail,
      ),
    );

    return Response.json({
      ok: true,
      clubId,
      page: { limit, offset, total: Number(totals[0]?.total ?? 0) },
      members,
    });
  });
}

/**
 * POST /api/clubs/:clubId/members — add an existing account by email.
 *
 * Authorization: same wrapper as GET, but gated on `members.create`.
 * The new membership is ALWAYS `pending`: status, membership number, join
 * and approval dates are server-owned, and any attempt to send them is a
 * 400 (see lib/club-member-writes.ts), not a silently ignored field.
 */
export async function POST(req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["members.create"], async ({ clubId, user, access }) => {
    const body = await readJsonBody(req);
    if (!body.ok) return body.response;

    const parsed = parseCreateMemberBody(body.value);
    if (!parsed.ok) return invalidFields(parsed.errors);
    const { email, membershipType, playerAge, guardianUserId } = parsed.value;

    const db = getDb();

    // Only existing accounts can be added — this endpoint never creates a
    // user or sends an invitation.
    const target = await findUserByEmail(db, email);
    if (!target) {
      return Response.json(
        {
          error: "user_not_found",
          message:
            "No account uses that email address. Ask them to register first — this endpoint does not create accounts or send invites.",
        },
        { status: 404 },
      );
    }

    const result = await createMembership(db, {
      clubId,
      userId: target.id,
      membershipType,
      actorUserId: user.id,
      ...requestMeta(req),
    });

    if (!result.ok) {
      if (result.code === "duplicate") {
        return Response.json(
          {
            error: "duplicate_membership",
            message: `That account already has a ${result.existingStatus} membership in this club.`,
            membershipId: result.existingMembershipId,
            status: result.existingStatus,
          },
          { status: 409 },
        );
      }
      return notFoundClub();
    }

    // A player age is stored as a club-scoped profile so junior safeguarding
    // and role compatibility work immediately, including for pending players.
    if (membershipType === "player" && playerAge !== undefined) {
      const now = new Date();
      const dateOfBirth = `${now.getUTCFullYear() - playerAge}-${String(now.getUTCMonth() + 1).padStart(2, "0")}-${String(now.getUTCDate()).padStart(2, "0")}`;
      await db
        .insert(playerProfiles)
        .values({
          userId: target.id,
          clubId,
          dateOfBirth,
          profileStatus: "active",
        })
        .onConflictDoUpdate({
          target: [playerProfiles.userId, playerProfiles.clubId],
          set: { dateOfBirth, profileStatus: "active", updatedAt: now },
        });
    }

    let guardianLinked = false;
    let guardianLinkMessage: string | undefined;
    if (membershipType === "player" && guardianUserId) {
      const guardianResult = await linkGuardian(db, {
        clubId,
        actorUserId: user.id,
        parentUserId: guardianUserId,
        childUserId: target.id,
        verify: true,
      });
      if (guardianResult.ok || guardianResult.code === "duplicate") {
        guardianLinked = true;
      } else {
        guardianLinkMessage =
          guardianResult.code === "not_a_club_member"
            ? "The guardian must be an active club member; the link can be completed after the player is approved."
            : guardianResult.code === "same_person"
              ? "A player cannot be their own guardian."
              : "The guardian link could not be created; use Guardian links to finish it later.";
      }
    }

    const record = await getMemberRecord(db, clubId, result.membership.id);
    if (!record) return notFoundMember();
    return Response.json(
      {
        ok: true,
        clubId,
        member: serialiseMember(record, canSeeMemberEmail(access.permissions)),
        guardianLinked,
        ...(guardianLinkMessage ? { guardianLinkMessage } : {}),
      },
      { status: 201 },
    );
  });
}
