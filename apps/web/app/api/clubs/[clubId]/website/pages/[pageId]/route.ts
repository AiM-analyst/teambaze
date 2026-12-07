/**
 * PATCH /api/clubs/:clubId/website/pages/:pageId
 *
 * Body: { title?, blocks?, published? }
 * - blocks  → saved as a NEW draft version (website.manage)
 * - published → publish/unpublish, which snapshots the draft (website.publish)
 *
 * Blocks are normalised server-side to a known set of kinds; arbitrary HTML
 * from the client is never stored or rendered.
 */
import {
  getDb,
  saveWebsitePageDraft,
  setWebsitePagePublished,
} from "@teambaze/database";
import { withClubAccess } from "../../../../../../../lib/club-route";
import { readJsonBody } from "../../../../../../../lib/club-write-http";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: { clubId: string; pageId: string };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PATCH(req: Request, { params }: RouteParams): Promise<Response> {
  const pageId = params.pageId?.trim() ?? "";
  if (!UUID_RE.test(pageId)) {
    return Response.json({ error: "invalid_request", message: "pageId must be a UUID." }, { status: 400 });
  }

  const body = await readJsonBody(req);
  if (!body.ok) return body.response;
  const raw = (body.value ?? {}) as Record<string, unknown>;

  const wantsPublish = raw.published !== undefined;
  const wantsContent = raw.blocks !== undefined || raw.title !== undefined;
  if (!wantsPublish && !wantsContent) {
    return Response.json({ error: "invalid_request", message: "Nothing to update." }, { status: 400 });
  }

  if (wantsContent) {
    return withClubAccess(params.clubId, ["website.manage"], async ({ clubId, user }) => {
      const result = await saveWebsitePageDraft(getDb(), {
        clubId,
        pageId,
        actorUserId: user.id,
        title: typeof raw.title === "string" ? raw.title.trim().slice(0, 200) : undefined,
        blocks: raw.blocks,
      });
      if (!result.ok) {
        return Response.json({ error: "not_found", message: "No such page in this club." }, { status: 404 });
      }
      return Response.json({ ok: true, clubId, pageId });
    });
  }

  return withClubAccess(params.clubId, ["website.publish"], async ({ clubId, user }) => {
    const result = await setWebsitePagePublished(getDb(), {
      clubId,
      pageId,
      actorUserId: user.id,
      published: raw.published === true,
    });
    if (!result.ok) {
      return Response.json({ error: "not_found", message: "No such page in this club." }, { status: 404 });
    }
    return Response.json({ ok: true, clubId, pageId, published: raw.published === true });
  });
}
