import { getDb, listWebsiteEnquiries, markEnquiryHandled } from "@teambaze/database";
import { withClubAccess } from "../../../../../../lib/club-route";
import { readJsonBody } from "../../../../../../lib/club-write-http";

export const dynamic = "force-dynamic";

type Context = { params: { clubId: string } };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const headers = { "Cache-Control": "private, no-store" };

export async function GET(_req: Request, { params }: Context) {
  return withClubAccess(params.clubId, ["website.manage"], async ({ clubId }) => {
    const enquiries = await listWebsiteEnquiries(getDb(), clubId);
    return Response.json({ enquiries }, { headers });
  });
}

export async function PATCH(req: Request, { params }: Context) {
  return withClubAccess(params.clubId, ["website.manage"], async ({ clubId, user }) => {
    const body = await readJsonBody(req);
    if (!body.ok) return body.response;

    const { enquiryId, handled } = (body.value ?? {}) as { enquiryId?: unknown; handled?: unknown };
    if (typeof enquiryId !== "string" || !uuid.test(enquiryId) || typeof handled !== "boolean") {
      return Response.json({ error: "invalid_request" }, { status: 400, headers });
    }
    const result = await markEnquiryHandled(getDb(), { clubId, enquiryId, handled, actorUserId: user.id });
    if (!result.ok) return Response.json({ error: result.code }, { status: 404, headers });
    return Response.json({ enquiry: result.enquiry }, { headers });
  });
}
