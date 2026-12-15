/**
 * GET  /api/clubs/:clubId/website — site state + pages with draft blocks
 * POST /api/clubs/:clubId/website — make the site public
 *
 * GET needs `website.view`. Launch requires `website.publish` and a published homepage.
 */
import { getDb, getWebsiteState, publishClubWebsite, unpublishClubWebsite } from "@teambaze/database";
import { withClubAccess } from "../../../../../lib/club-route";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: { clubId: string };
}

export async function GET(_req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["website.view"], async ({ clubId }) => {
    const state = await getWebsiteState(getDb(), clubId);
    return Response.json({ ok: true, clubId, website: state });
  });
}

export async function POST(_req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["website.publish"], async ({ clubId, user }) => {
    const result = await publishClubWebsite(getDb(), { clubId, actorUserId: user.id });
    if (!result.ok) {
      if (result.code === "no_pages") {
        return Response.json(
          { error: "no_pages", message: "Create at least one page before publishing." },
          { status: 400 },
        );
      }
      return Response.json(
        {
          error: "home_unpublished",
          message: "Publish your homepage before launching the site.",
        },
        { status: 400 },
      );
    }
    return Response.json({ ok: true, clubId });
  });
}


export async function PATCH(req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["website.publish"], async ({ clubId, user }) => {
    const input = await req.json().catch(() => null) as { published?: unknown } | null;
    if (input?.published !== false) {
      return Response.json({ error: "invalid_request" }, { status: 400 });
    }
    await unpublishClubWebsite(getDb(), { clubId, actorUserId: user.id });
    return Response.json({ ok: true, clubId });
  });
}
