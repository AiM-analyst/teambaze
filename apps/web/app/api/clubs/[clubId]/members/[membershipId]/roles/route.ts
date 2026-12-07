/**
 * PATCH /api/clubs/:clubId/members/:membershipId/roles
 *
 * Body: { "grant": ["coach"], "revoke": ["team_manager"] } — both optional,
 * at least one non-empty. Gated on the EXISTING `roles.manage` permission
 * (seeded and granted to club_admin / club_owner); no new permission is
 * invented for this endpoint.
 *
 * Refusals, in order:
 * - unknown or platform-scoped role key      → 400 invalid_role
 * - `club_owner` grant or revoke             → 400 protected_role
 * - acting on your own membership            → 403 self_edit (no self-escalation)
 * - membership id from another club          → 404 (not a cross-club write)
 *
 * Deny-overrides is a property of the read path (requireClubAccess resolves
 * effective permissions with denials winning), so it is preserved: removing
 * a grant here cannot override an explicit user-level denial.
 */
import { getDb, getMemberRecord, listAssignableClubRoles, setMembershipRoles } from "@teambaze/database";
import { withClubAccess } from "../../../../../../../lib/club-route";
import {
  canSeeMemberEmail,
  isMembershipId,
  serialiseMember,
} from "../../../../../../../lib/club-members";
import { parseRolesBody } from "../../../../../../../lib/club-member-writes";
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

/**
 * GET /api/clubs/:clubId/members/:membershipId/roles
 *
 * Catalogue for the role picker. The membership id is validated against the
 * club so a caller cannot probe another tenant; roles.manage is required.
 * Platform-scoped and protected roles are excluded from the catalogue, but
 * the PATCH handler remains the authority on what may actually be assigned.
 */
export async function GET(_req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["roles.manage"], async ({ clubId }) => {
    const membershipId = params.membershipId?.trim() ?? "";
    if (!isMembershipId(membershipId)) return invalidMembershipId();
    const db = getDb();
    const member = await getMemberRecord(db, clubId, membershipId);
    if (!member) return notFoundMember();
    return Response.json({ ok: true, clubId, roles: await listAssignableClubRoles(db) });
  });
}

export async function PATCH(req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["roles.manage"], async ({ clubId, user, access }) => {
    const membershipId = params.membershipId?.trim() ?? "";
    if (!isMembershipId(membershipId)) return invalidMembershipId();

    const body = await readJsonBody(req);
    if (!body.ok) return body.response;
    const parsed = parseRolesBody(body.value);
    if (!parsed.ok) return invalidFields(parsed.errors);

    const db = getDb();
    const result = await setMembershipRoles(db, {
      clubId,
      membershipId,
      actorMembershipId: access.membershipId,
      actorUserId: user.id,
      grant: parsed.value.grant,
      revoke: parsed.value.revoke,
      ...requestMeta(req),
    });

    if (!result.ok) {
      switch (result.code) {
        case "not_found":
          return notFoundMember();
        case "self_edit":
          return Response.json(
            {
              error: "self_edit_forbidden",
              message: "You cannot change the roles on your own membership.",
            },
            { status: 403 },
          );
        case "protected_role":
          return Response.json(
            {
              error: "protected_role",
              message: `The ${result.roles.join(", ")} role cannot be changed through this endpoint.`,
              roles: result.roles,
            },
            { status: 400 },
          );
        case "invalid_role":
          return Response.json(
            {
              error: "invalid_role",
              message: `Not an assignable club role: ${result.roles.join(", ")}.`,
              roles: result.roles,
            },
            { status: 400 },
          );
        case "role_conflict":
          return Response.json(
            {
              error: "role_conflict",
              message: result.conflicts[0]?.message ?? "Those roles cannot be combined.",
              conflicts: result.conflicts,
            },
            { status: 400 },
          );
      }
    }

    const record = await getMemberRecord(db, clubId, membershipId);
    if (!record) return notFoundMember();
    return Response.json({
      ok: true,
      clubId,
      roles: result.roles,
      member: serialiseMember(record, canSeeMemberEmail(access.permissions)),
    });
  });
}
