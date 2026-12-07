/** Complete onboarding and open the real Club Admin workspace. */
import { completeOnboarding, getDb, getOnboardingReview } from "@teambaze/database";
import { withClubAccess } from "../../../../lib/club-route";
import { ACTIVE_CLUB_COOKIE } from "../../../../lib/club-workspace";

export const dynamic = "force-dynamic";

export async function POST(req: Request): Promise<Response> {
 let body: { clubId?: string };
 try { body = await req.json(); } catch { return Response.json({ error: "invalid_request" }, { status: 400 }); }
 const clubId = body.clubId ?? "";
 return withClubAccess(clubId, ["club.manage"], async ({ clubId, user }) => {
 const review = await getOnboardingReview(getDb(), clubId);
 if (!review) return Response.json({ error: "not_found" }, { status: 404 });
 if (!review.readiness.identity || !review.readiness.owner) {
 return Response.json({ error: "incomplete", message: "Save the club identity before launching." }, { status: 409 });
 }
 await completeOnboarding(getDb(), clubId, user.id);
 const parts = [`${ACTIVE_CLUB_COOKIE}=${clubId}`, "Path=/", "HttpOnly", "SameSite=Lax", "Max-Age=2592000"];
 if (process.env.NODE_ENV === "production") parts.push("Secure");
 return Response.json({ ok: true, clubId, next: "/overview" }, { headers: { "Set-Cookie": parts.join("; "), "Cache-Control": "no-store" } });
 });
}
