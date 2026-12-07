/**
 * GET  /api/clubs/:clubId/website — site state + pages with draft blocks
 * POST /api/clubs/:clubId/website — publish the whole site
 *
 * GET needs `website.view`, publishing needs `website.publish`. Publishing
 * refuses while any page is still a draft, so a half-built site can never go
 * live by accident.
 */
import { getDb, getWebsiteState, publishClubWebsite } from "@teambaze/database";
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
          error: "unpublished_pages",
          message: `Publish these pages first: ${result.pages.join(", ")}.`,
          pages: result.pages,
        },
        { status: 400 },
      );
    }
    return Response.json({ ok: true, clubId });
  });
}
