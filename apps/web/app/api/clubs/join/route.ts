/** Existing account joins a club by code; membership is pending, no role grant. */
import { getDb, joinClubWithCode } from "@teambaze/database";
import { getCurrentUser } from "../../../../lib/auth";

export const dynamic = "force-dynamic";

export async function POST(req: Request): Promise<Response> {
  const session = await getCurrentUser();
  if (!session) return Response.json({ error: "unauthenticated" }, { status: 401 });
  if (!session.user.emailVerifiedAt) return Response.json({ error: "email_unverified" }, { status: 403 });
  let body: { code?: string };
  try { body = await req.json(); } catch { return Response.json({ error: "invalid_request" }, { status: 400 }); }
  if (!body.code?.trim()) return Response.json({ error: "invalid_request" }, { status: 400 });
  const result = await joinClubWithCode(getDb(), {
    code: body.code,
    userId: session.user.id,
    email: session.user.email,
  });
  if (!result.ok) return Response.json({ error: "invalid_code" }, { status: 404 });
  return Response.json({ ok: true, ...result.value });
}
