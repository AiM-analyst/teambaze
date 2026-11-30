/**
 * POST /api/clubs/:clubId/members/:membershipId/suspend
 *
 * active → suspended. Gated on `members.suspend`.
 *
 * Body is optional: `{ "reason": "…" }` (≤ 500 chars) is recorded in the
 * audit row only — there is no suspension-reason column. Roles are NOT
 * revoked: `suspended` memberships fail the active-membership check in
 * requireClubAccess(), which is what removes access to club resources, and
 * revoking roles here would silently lose them on reinstatement.
 */
import { getDb, getMemberRecord, suspendMembership } from "@teambaze/database";
import { withClubAccess } from "../../../../../../../lib/club-route";
import {
  canSeeMemberEmail,
  isMembershipId,
  serialiseMember,
} from "../../../../../../../lib/club-members";
import { parseSuspendBody, transitionMessage } from "../../../../../../../lib/club-member-writes";
import {
  invalidFields,
  invalidMembershipId,
  notFoundMember,
  readJsonBody,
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

    const body = await readJsonBody(req);
    if (!body.ok) return body.response;
    const parsed = parseSuspendBody(body.value);
    if (!parsed.ok) return invalidFields(parsed.errors);

    const db = getDb();
    const result = await suspendMembership(db, {
      clubId,
      membershipId,
      actorUserId: user.id,
      reason: parsed.value.reason ?? null,
      ...requestMeta(req),
    });

    if (!result.ok) {
      if (result.code === "not_found") return notFoundMember();
      if (result.code !== "invalid_transition") return notFoundMember();
      return Response.json(
        {
          error: "invalid_transition",
          message: transitionMessage("suspend", result.currentStatus),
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
