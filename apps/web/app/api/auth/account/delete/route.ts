/** POST /api/auth/account/delete — permanently disable the signed-in identity.
 *
 * Club data is retained for continuity, but the identity is deactivated,
 * personally-authenticated sessions are revoked, and ownership references are
 * cleared. The user must prove the password and type DELETE so this cannot be
 * triggered by an unattended session.
 */
import { and, eq } from "drizzle-orm";
import { externalIdentities, getDb } from "@teambaze/database";
import { SECURITY_EVENTS, verifyPassword } from "@teambaze/auth";
import {
  clearSessionCookieHeader,
  getCurrentUser,
  recordAudit,
  recordSecurityEvent,
  requestContext,
} from "../../../../../lib/auth";
import { deactivateAccount } from "../../../../../lib/account-deletion";

export const dynamic = "force-dynamic";

const DELETE_PENDING_COOKIE = "tb_account_delete_pending";

function pendingCookie(value: string): string {
  const parts = [
    `${DELETE_PENDING_COOKIE}=${value}`,
    "Path=/api/auth",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=600",
  ];
  if (process.env.NODE_ENV === "production") parts.push("Secure");
  return parts.join("; ");
}

export async function POST(req: Request): Promise<Response> {
  const session = await getCurrentUser();
  if (!session) return Response.json({ error: "unauthenticated" }, { status: 401 });

  let body: { password?: string; confirmation?: string; provider?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return Response.json({ error: "invalid_request", message: "Request body must be valid JSON." }, { status: 400 });
  }

  if (body.confirmation?.trim().toUpperCase() !== "DELETE") {
    return Response.json({ error: "confirmation_required", message: "Type DELETE to confirm account deletion." }, { status: 400 });
  }

  // OAuth-only users do not have a local password. Preserve the confirmation
  // in a short-lived, HttpOnly cookie and send them through provider re-auth.
  if (!body.password) {
    if (body.provider !== "google") {
      return Response.json({ error: "reauthentication_required", message: "Use your sign-in provider to confirm this account deletion." }, { status: 400 });
    }
    const db = getDb();
    const [identity] = await db
      .select({ id: externalIdentities.id })
      .from(externalIdentities)
      .where(and(eq(externalIdentities.userId, session.user.id), eq(externalIdentities.provider, "google")))
      .limit(1);
    if (!identity) {
      return Response.json({ error: "google_not_linked", message: "No Google sign-in is linked to this account." }, { status: 400 });
    }
    return Response.json(
      { ok: false, reauthUrl: "/api/auth/google/start?intent=account-delete" },
      { headers: { "Set-Cookie": pendingCookie("DELETE"), "Cache-Control": "no-store" } },
    );
  }

  if (!session.user.passwordHash || !verifyPassword(body.password, session.user.passwordHash)) {
    await recordSecurityEvent({ userId: session.user.id, eventType: SECURITY_EVENTS.loginFailed, ...requestContext(), metadata: "account_delete_wrong_password" });
    return Response.json({ error: "invalid_password", message: "That password is not correct." }, { status: 401 });
  }

  await deactivateAccount(session.user.id);

  await recordSecurityEvent({ userId: session.user.id, eventType: "account_deleted", ...requestContext() });
  await recordAudit({ actorUserId: session.user.id, action: "account.deleted", resourceType: "user", resourceId: session.user.id });

  return Response.json({ ok: true, message: "Your account has been deleted." }, { headers: { "Set-Cookie": clearSessionCookieHeader(), "Cache-Control": "no-store" } });
}
