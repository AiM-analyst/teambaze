/**
 * POST /api/clubs/switch — choose the active club for this browser.
 *
 * The body's clubId is a PREFERENCE, not proof of access. It is accepted only
 * if the signed-in user has an ACTIVE membership there; the membership and
 * permissions are re-resolved server-side before the cookie is written. The
 * dashboard layout independently re-validates them on every request.
 */
import { getDb, getUserClubs, requireActiveMembership } from "@teambaze/database";
import { getCurrentUser } from "../../../../lib/auth";
import { ACTIVE_CLUB_COOKIE } from "../../../../lib/club-workspace";

export const dynamic = "force-dynamic";

export async function POST(req: Request): Promise<Response> {
  const session = await getCurrentUser();
  if (!session) return Response.json({ error: "unauthenticated" }, { status: 401 });

  let body: { clubId?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return Response.json({ error: "invalid_request" }, { status: 400 });
  }
  const clubId = (body.clubId ?? "").trim();
  if (!clubId) return Response.json({ error: "invalid_request" }, { status: 400 });

  const db = getDb();
  const clubs = await getUserClubs(db, session.user.id);
  if (!clubs.some((c) => c.id === clubId)) {
    // Deliberately indistinguishable from a club that does not exist.
    return Response.json(
      { error: "not_found", message: "No active membership in that club." },
      { status: 404 },
    );
  }
  await requireActiveMembership(db, { userId: session.user.id, clubId });

  const parts = [
    `${ACTIVE_CLUB_COOKIE}=${clubId}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=2592000",
  ];
  if (process.env.NODE_ENV === "production") parts.push("Secure");
  return Response.json(
    { ok: true, clubId },
    { headers: { "Set-Cookie": parts.join("; "), "Cache-Control": "no-store" } },
  );
}
