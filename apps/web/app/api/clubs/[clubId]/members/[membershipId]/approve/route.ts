/**
 * POST /api/clubs/:clubId/members/:membershipId/approve
 *
 * pending → active. Gated on `members.approve`.
 *
 * The transition is a single conditional UPDATE scoped to the authorised
 * club, so:
 * - another club's membership id is a 404, never a cross-tenant write
 * - approving an already-active membership is a 409, not a second grant
 * - two concurrent approvals cannot both succeed
 */
import { approveMembership, getDb, getMemberRecord } from "@teambaze/database";
import { withClubAccess } from "../../../../../../../lib/club-route";
import {
  canSeeMemberEmail,
  isMembershipId,
  serialiseMember,
} from "../../../../../../../lib/club-members";
import { transitionMessage } from "../../../../../../../lib/club-member-writes";
import {
  invalidMembershipId,
  notFoundMember,
  requestMeta,
} from "../../../../../../../lib/club-write-http";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: { clubId: string; membershipId: string };
}

export async function POST(req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["members.approve"], async ({ clubId, user, access }) => {
    const membershipId = params.membershipId?.trim() ?? "";
    if (!isMembershipId(membershipId)) return invalidMembershipId();

    const db = getDb();
    const result = await approveMembership(db, {
      clubId,
      membershipId,
      actorUserId: user.id,
      ...requestMeta(req),
    });

    if (!result.ok) {
      if (result.code === "not_found") return notFoundMember();
      if (result.code !== "invalid_transition") return notFoundMember();
      return Response.json(
        {
          error: "invalid_transition",
          message: transitionMessage("approve", result.currentStatus),
          status: result.currentStatus,
        },
        { status: 409 },
      );
    }

    const record = await getMemberRecord(db, clubId, result.membership.id);
    if (!record) return notFoundMember();
    return Response.json({
      ok: true,
      clubId,
      member: serialiseMember(record, canSeeMemberEmail(access.permissions)),
    });
  });
}
