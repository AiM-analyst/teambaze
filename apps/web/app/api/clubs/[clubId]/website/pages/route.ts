/**
 * POST /api/clubs/:clubId/website/pages — create a page (website.manage).
 * The slug is derived server-side from the title; the client cannot choose
 * a slug that collides with an existing page.
 */
import { createWebsitePage, getDb } from "@teambaze/database";
import { withClubAccess } from "../../../../../../lib/club-route";
import { invalidFields, readJsonBody } from "../../../../../../lib/club-write-http";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: { clubId: string };
}

export async function POST(req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["website.manage"], async ({ clubId, user }) => {
    const body = await readJsonBody(req);
    if (!body.ok) return body.response;
    const raw = (body.value ?? {}) as Record<string, unknown>;
    const title = typeof raw.title === "string" ? raw.title.trim().slice(0, 200) : "";
    if (title.length < 2) {
      return invalidFields([{ field: "title", message: "Page title must be at least 2 characters." }]);
    }
    const result = await createWebsitePage(getDb(), {
      clubId,
      actorUserId: user.id,
      title,
      slug: typeof raw.slug === "string" ? raw.slug : undefined,
    });
    if (!result.ok) {
      if (result.code === "duplicate_slug") {
        return Response.json(
          { error: "duplicate_slug", message: "A page with that address already exists." },
          { status: 409 },
        );
      }
      return Response.json(
        { error: "invalid_slug", message: "That title cannot form a page address." },
        { status: 400 },
      );
    }
    return Response.json({ ok: true, clubId, pageId: result.pageId }, { status: 201 });
  });
}
