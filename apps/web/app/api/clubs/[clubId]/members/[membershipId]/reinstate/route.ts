/**
 * POST /api/clubs/:clubId/members/:membershipId/reinstate
 *
 * suspended → active. Gated on `members.suspend` (the same capability that
 * can suspend a member is the one that can undo it — `members.approve`
 * governs the pending → active step, not this one).
 *
 * Roles are left exactly as they were: suspension never revoked them, and
 * a role revoked explicitly must stay revoked.
 */
import { getDb, getMemberRecord, reinstateMembership } from "@teambaze/database";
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
  return withClubAccess(params.clubId, ["members.suspend"], async ({ clubId, user, access }) => {
    const membershipId = params.membershipId?.trim() ?? "";
    if (!isMembershipId(membershipId)) return invalidMembershipId();

    const db = getDb();
    const result = await reinstateMembership(db, {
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
          message: transitionMessage("reinstate", result.currentStatus),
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
