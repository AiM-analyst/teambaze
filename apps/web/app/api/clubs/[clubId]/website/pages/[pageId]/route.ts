/**
 * PATCH  /api/clubs/:clubId/website/pages/:pageId
 * DELETE /api/clubs/:clubId/website/pages/:pageId
 *
 * PATCH body (any combination):
 *   { blocks }                                  → new draft version (website.manage)
 *   { title, slug, isHome, showInNav, sortOrder } → page settings (website.manage)
 *   { published }                               → publish/unpublish (website.publish)
 *
 * Blocks are normalised server-side to a known set of kinds; arbitrary HTML
 * from the client is never stored or rendered.
 */
import {
  deleteWebsitePage,
  getDb,
  moveWebsitePage,
  saveWebsitePageDraft,
  setWebsitePagePublished,
  updateWebsitePageSettings,
} from "@teambaze/database";
import { withClubAccess } from "../../../../../../../lib/club-route";
import { readJsonBody } from "../../../../../../../lib/club-write-http";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: { clubId: string; pageId: string };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function badPageId(): Response {
  return Response.json(
    { error: "invalid_request", message: "pageId must be a UUID." },
    { status: 400 },
  );
}

export async function PATCH(req: Request, { params }: RouteParams): Promise<Response> {
  const pageId = params.pageId?.trim() ?? "";
  if (!UUID_RE.test(pageId)) return badPageId();

  const body = await readJsonBody(req);
  if (!body.ok) return body.response;
  const raw = (body.value ?? {}) as Record<string, unknown>;

  if (raw.move !== undefined) {
    const move = raw.move;
    if (move !== "up" && move !== "down") {
      return Response.json({ error: "invalid_request", message: "Choose up or down." }, { status: 400 });
    }
    return withClubAccess(params.clubId, ["website.manage"], async ({ clubId, user }) => {
      const result = await moveWebsitePage(getDb(), { clubId, pageId, actorUserId: user.id, move });
      return Response.json(result, { status: result.ok ? 200 : 404 });
    });
  }
  const wantsPublish = raw.published !== undefined;
  const wantsBlocks = raw.blocks !== undefined;
  const wantsSettings =
    raw.title !== undefined ||
    raw.slug !== undefined ||
    raw.isHome !== undefined ||
    raw.showInNav !== undefined ||
    raw.sortOrder !== undefined;

  if (!wantsPublish && !wantsBlocks && !wantsSettings) {
    return Response.json({ error: "invalid_request", message: "Nothing to update." }, { status: 400 });
  }

  if (wantsBlocks) {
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

  if (wantsSettings) {
    return withClubAccess(params.clubId, ["website.manage"], async ({ clubId, user }) => {
      const result = await updateWebsitePageSettings(getDb(), {
        clubId,
        pageId,
        actorUserId: user.id,
        title: typeof raw.title === "string" ? raw.title.trim().slice(0, 200) : undefined,
        slug: typeof raw.slug === "string" ? raw.slug : undefined,
        isHome: typeof raw.isHome === "boolean" ? raw.isHome : undefined,
        showInNav: typeof raw.showInNav === "boolean" ? raw.showInNav : undefined,
        sortOrder: typeof raw.sortOrder === "number" ? raw.sortOrder : undefined,
      });
      if (!result.ok) {
        const messages: Record<string, string> = {
          not_found: "No such page in this club.",
          duplicate_slug: "Another page already uses that address.",
          invalid_slug: "That title cannot form a page address.",
        };
        return Response.json(
          { error: result.code, message: messages[result.code] ?? "That change could not be saved." },
          { status: result.code === "not_found" ? 404 : 400 },
        );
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

export async function DELETE(_req: Request, { params }: RouteParams): Promise<Response> {
  const pageId = params.pageId?.trim() ?? "";
  if (!UUID_RE.test(pageId)) return badPageId();

  return withClubAccess(params.clubId, ["website.manage"], async ({ clubId, user }) => {
    const result = await deleteWebsitePage(getDb(), { clubId, pageId, actorUserId: user.id });
    if (!result.ok) {
      if (result.code === "last_page") {
        return Response.json(
          { error: "last_page", message: "A site needs at least one page." },
          { status: 400 },
        );
      }
      return Response.json({ error: "not_found", message: "No such page in this club." }, { status: 404 });
    }
    return Response.json({ ok: true, clubId, pageId });
  });
}
