/** POST /api/auth/account/delete — permanently disable the signed-in identity.
 *
 * Club data is retained for continuity, but the identity is deactivated,
 * personally-authenticated sessions are revoked, and ownership references are
 * cleared. The user must prove the password and type DELETE so this cannot be
 * triggered by an unattended session.
 */
import { and, eq, isNull } from "drizzle-orm";
import { clubs, getDb, mfaRecoveryCodes, sessions, users } from "@teambaze/database";
import { SECURITY_EVENTS, verifyPassword } from "@teambaze/auth";
import {
  clearSessionCookieHeader,
  getCurrentUser,
  recordAudit,
  recordSecurityEvent,
  requestContext,
} from "../../../../../lib/auth";

export const dynamic = "force-dynamic";

export async function POST(req: Request): Promise<Response> {
  const session = await getCurrentUser();
  if (!session) return Response.json({ error: "unauthenticated" }, { status: 401 });

  let body: { password?: string; confirmation?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return Response.json({ error: "invalid_request", message: "Request body must be valid JSON." }, { status: 400 });
  }

  if (body.confirmation?.trim().toUpperCase() !== "DELETE") {
    return Response.json({ error: "confirmation_required", message: "Type DELETE to confirm account deletion." }, { status: 400 });
  }
  if (!body.password || !session.user.passwordHash || !verifyPassword(body.password, session.user.passwordHash)) {
    await recordSecurityEvent({ userId: session.user.id, eventType: SECURITY_EVENTS.loginFailed, ...requestContext(), metadata: "account_delete_wrong_password" });
    return Response.json({ error: "invalid_password", message: "That password is not correct." }, { status: 401 });
  }

  const now = new Date();
  const db = getDb();
  await db.transaction(async (tx) => {
    await tx.update(clubs).set({ ownerUserId: null, updatedAt: now }).where(eq(clubs.ownerUserId, session.user.id));
    await tx.delete(mfaRecoveryCodes).where(eq(mfaRecoveryCodes.userId, session.user.id));
    await tx.update(users).set({
      accountStatus: "deactivated",
      deletedAt: now,
      mfaEnabled: false,
      mfaSecretEncrypted: null,
      mfaEnrolledAt: null,
      mfaLastUsedStep: null,
      updatedAt: now,
    }).where(eq(users.id, session.user.id));
    await tx.update(sessions).set({ revokedAt: now }).where(and(eq(sessions.userId, session.user.id), isNull(sessions.revokedAt)));
  });

  await recordSecurityEvent({ userId: session.user.id, eventType: "account_deleted", ...requestContext() });
  await recordAudit({ actorUserId: session.user.id, action: "account.deleted", resourceType: "user", resourceId: session.user.id });

  return Response.json({ ok: true, message: "Your account has been deleted." }, { headers: { "Set-Cookie": clearSessionCookieHeader(), "Cache-Control": "no-store" } });
}
