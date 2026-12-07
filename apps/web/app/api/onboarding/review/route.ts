/** Review actual saved club records for onboarding. */
import { getDb, getOnboardingReview } from "@teambaze/database";
import { withClubAccess } from "../../../../lib/club-route";

export const dynamic = "force-dynamic";

export async function GET(req: Request): Promise<Response> {
 const clubId = new URL(req.url).searchParams.get("clubId") ?? "";
 return withClubAccess(clubId, ["club.view"], async ({ clubId }) => {
 const review = await getOnboardingReview(getDb(), clubId);
 if (!review) return Response.json({ error: "not_found" }, { status: 404 });
 return Response.json({ ok: true, clubId, ...review });
 });
}
