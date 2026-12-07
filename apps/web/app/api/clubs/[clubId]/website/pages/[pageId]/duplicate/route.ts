/**
 * POST /api/clubs/:clubId/website/pages/:pageId/duplicate
 *
 * Copies a page (draft blocks included) under a free address. The copy is a
 * draft and never inherits the home flag.
 */
import { duplicateWebsitePage, getDb } from "@teambaze/database";
import { withClubAccess } from "../../../../../../../../lib/club-route";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: { clubId: string; pageId: string };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(_req: Request, { params }: RouteParams): Promise<Response> {
  const pageId = params.pageId?.trim() ?? "";
  if (!UUID_RE.test(pageId)) {
    return Response.json(
      { error: "invalid_request", message: "pageId must be a UUID." },
      { status: 400 },
    );
  }
  return withClubAccess(params.clubId, ["website.manage"], async ({ clubId, user }) => {
    const result = await duplicateWebsitePage(getDb(), { clubId, pageId, actorUserId: user.id });
    if (!result.ok) {
      return Response.json({ error: "not_found", message: "No such page in this club." }, { status: 404 });
    }
    return Response.json({ ok: true, clubId, pageId: result.pageId }, { status: 201 });
  });
}