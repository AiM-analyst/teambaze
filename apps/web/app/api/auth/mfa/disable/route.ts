/**
 * POST /api/auth/mfa/disable — turn MFA off.
 *
 * Body: { password, code } or { password, recoveryCode }.
 *
 * Requires the password **and** a second factor: a stolen session must not be
 * enough to strip MFA. Other sessions are signed out afterwards, and the
 * secret plus every recovery code is destroyed.
 */
import { and, eq, isNull, ne } from "drizzle-orm";
import { getDb, sessions, users } from "@teambaze/database";
import { SECURITY_EVENTS, verifyPassword } from "@teambaze/auth";
import {
  getCurrentUser,
  recordAudit,
  recordSecurityEvent,
  requestContext,
} from "../../../../../lib/auth";
import { disableMfa } from "../../../../../lib/mfa";

export const dynamic = "force-dynamic";

export async function POST(req: Request): Promise<Response> {
  const session = await getCurrentUser();
  if (!session) return Response.json({ error: "unauthenticated" }, { status: 401 });

  let body: { password?: string; code?: string; recoveryCode?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return Response.json({ error: "invalid_request" }, { status: 400 });
  }

  const password = body.password ?? "";
  const code = (body.code ?? "").replace(/\D/g, "");
  const recoveryCode = (body.recoveryCode ?? "").trim();

  if (!password || (!code && !recoveryCode)) {
    return Response.json(
      {
        error: "invalid_request",
        message: "Enter your password and a current authenticator or recovery code.",
      },
      { status: 400 },
    );
  }
  if (!session.user.passwordHash || !verifyPassword(password, session.user.passwordHash)) {
    await recordSecurityEvent({
      userId: session.user.id,
      eventType: SECURITY_EVENTS.mfaDisabled,
      ...requestContext(),
      metadata: "wrong_password",
    });
    return Response.json(
      { error: "invalid_password", message: "That password isn't correct." },
      { status: 401 },
    );
  }

  const result = await disableMfa({
    userId: session.user.id,
    code: code || undefined,
    recoveryCode: recoveryCode || undefined,
  });
  if (!result.ok) {
    return Response.json(
      {
        error: result.code,
        message:
          result.code === "invalid_code"
            ? "That code isn't valid. Nothing was changed."
            : "Two-factor authentication is not enabled on this account.",
      },
      { status: result.code === "not_enrolled" ? 409 : 401 },
    );
  }

  const db = getDb();
  const now = new Date();
  const revoked = await db
    .update(sessions)
    .set({ revokedAt: now })
    .where(
      and(
        eq(sessions.userId, session.user.id),
        isNull(sessions.revokedAt),
        ne(sessions.id, session.sessionId),
      ),
    )
    .returning({ id: sessions.id });

  await recordSecurityEvent({
    userId: session.user.id,
    eventType: SECURITY_EVENTS.mfaDisabled,
    ...requestContext(),
    metadata: `revoked_other_sessions:${revoked.length}`,
  });
  await recordAudit({
    actorUserId: session.user.id,
    action: "account.mfa_disabled",
    resourceType: "user",
    resourceId: session.user.id,
    metadata: { otherSessionsRevoked: revoked.length },
  });
  await db
    .update(users)
    .set({ updatedAt: now })
    .where(eq(users.id, session.user.id));

  return Response.json({
    ok: true,
    revokedOtherSessions: revoked.length,
    message: "Two-factor authentication is off. Other devices have been signed out.",
  });
}
