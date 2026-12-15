import { applyWebsiteTemplate, getDb } from "@teambaze/database";
import { withClubAccess } from "../../../../../../lib/club-route";
import { readJsonBody } from "../../../../../../lib/club-write-http";

export async function POST(req: Request, { params }: { params: { clubId: string } }) {
  return withClubAccess(params.clubId, ["website.manage"], async ({ clubId, user }) => {
    const body = await readJsonBody(req);
    if (!body.ok) return body.response;
    const templateKey = (body.value as { templateKey?: unknown } | null)?.templateKey;
    if (typeof templateKey !== "string") {
      return Response.json({ error: "invalid_template" }, { status: 400 });
    }
    const result = await applyWebsiteTemplate(getDb(), { clubId, actorUserId: user.id, templateKey });
    return Response.json(result, { status: result.ok ? 200 : 400 });
  });
}
