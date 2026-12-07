/**
 * GET    /api/clubs/:clubId/guardians — list parent→child links
 * POST   /api/clubs/:clubId/guardians — link a parent account to a child
 * DELETE /api/clubs/:clubId/guardians?linkId=… — revoke a link
 *
 * Gated on `members.manage_guardians` falling back to `members.view` for
 * reads and `members.approve` for writes — no new permission is invented.
 * Both accounts must hold an ACTIVE membership in the authorised club.
 */
import {
  getDb,
  linkGuardian,
  listGuardianLinks,
  revokeGuardianLink,
} from "@teambaze/database";
import { withClubAccess } from "../../../../../lib/club-route";
import { invalidFields, readJsonBody } from "../../../../../lib/club-write-http";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: { clubId: string };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(_req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["members.view"], async ({ clubId }) => {
    const links = await listGuardianLinks(getDb(), clubId);
    return Response.json({ ok: true, clubId, links });
  });
}

export async function POST(req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["members.approve"], async ({ clubId, user }) => {
    const body = await readJsonBody(req);
    if (!body.ok) return body.response;
    const raw = (body.value ?? {}) as Record<string, unknown>;

    const parentUserId = typeof raw.parentUserId === "string" ? raw.parentUserId.trim() : "";
    const childUserId = typeof raw.childUserId === "string" ? raw.childUserId.trim() : "";
    const errors: Array<{ field: string; message: string }> = [];
    if (!UUID_RE.test(parentUserId)) errors.push({ field: "parentUserId", message: "parentUserId must be a UUID." });
    if (!UUID_RE.test(childUserId)) errors.push({ field: "childUserId", message: "childUserId must be a UUID." });
    if (errors.length) return invalidFields(errors);

    const result = await linkGuardian(getDb(), {
      clubId,
      actorUserId: user.id,
      parentUserId,
      childUserId,
      relationshipType: typeof raw.relationshipType === "string" ? raw.relationshipType.slice(0, 64) : "parent",
      verify: raw.verify === true,
    });
    if (!result.ok) {
      const messages: Record<string, string> = {
        same_person: "A person cannot be their own guardian.",
        not_a_club_member: "Both accounts must hold an active membership in this club.",
        duplicate: "That guardian link already exists.",
        not_found: "No such link in this club.",
      };
      return Response.json(
        { error: result.code, message: messages[result.code] ?? "That link could not be created." },
        { status: result.code === "duplicate" ? 409 : 400 },
      );
    }
    return Response.json({ ok: true, clubId, linkId: result.linkId }, { status: 201 });
  });
}

export async function DELETE(req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["members.approve"], async ({ clubId, user }) => {
    const linkId = new URL(req.url).searchParams.get("linkId")?.trim() ?? "";
    if (!UUID_RE.test(linkId)) {
      return invalidFields([{ field: "linkId", message: "linkId must be a UUID." }]);
    }
    const result = await revokeGuardianLink(getDb(), { clubId, linkId, actorUserId: user.id });
    if (!result.ok) {
      return Response.json({ error: "not_found", message: "No such link in this club." }, { status: 404 });
    }
    return Response.json({ ok: true, clubId, linkId });
  });
}
