/** Persist organisation choice before a club row exists. */
import { getDb, savePreClubDraft, type OrganisationType } from "@teambaze/database";
import { getCurrentUser } from "../../../../lib/auth";

export const dynamic = "force-dynamic";

export async function PATCH(req: Request): Promise<Response> {
  const session = await getCurrentUser();
  if (!session) return Response.json({ error: "unauthenticated" }, { status: 401 });
  let body: { organisationType?: string; data?: Record<string, unknown> };
  try { body = await req.json(); } catch { return Response.json({ error: "invalid_request" }, { status: 400 }); }
  const allowed = ["club", "academy", "franchise"];
  if (body.organisationType && !allowed.includes(body.organisationType)) {
    return Response.json({ error: "invalid_request", message: "Choose a valid organisation type." }, { status: 400 });
  }
  await savePreClubDraft(getDb(), session.user.id, {
    organisationType: body.organisationType as OrganisationType | undefined,
    data: body.data && typeof body.data === "object" && !Array.isArray(body.data) ? body.data : undefined,
  });
  return Response.json({ ok: true });
}
