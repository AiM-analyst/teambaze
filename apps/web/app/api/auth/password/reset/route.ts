/**
 * POST /api/auth/password/reset — set a new password with a reset token.
 * Validates single-use + expiry, enforces policy, revokes ALL sessions,
 * records audit + sends security notification.
 */
import { and, eq, gt, isNull } from "drizzle-orm";
import { getDb, passwordResets, users } from "@teambaze/database";
import {
  SECURITY_EVENTS,
  hashPassword,
  sha256Hex,
  validatePassword,
} from "@teambaze/auth";
import { dispatchEmail } from "../../../../../lib/email";
import {
  recordAudit,
  recordSecurityEvent,
  requestContext,
  revokeAllUserSessions,
} from "../../../../../lib/auth";
import { passwordChangedTemplate } from "@teambaze/notifications";

export const dynamic = "force-dynamic";

export async function POST(req: Request): Promise<Response> {
  let body: { token?: string; password?: string; confirm?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return Response.json({ error: "invalid_request" }, { status: 400 });
  }
  const token = (body.token ?? "").trim();
  const password = body.password ?? "";
  if (!token)
    return Response.json(
      { error: "invalid_token", message: "This reset link is invalid or has expired." },
      { status: 400 },
    );
  const pw = validatePassword(password);
  if (!pw.valid)
    return Response.json(
      { error: "weak_password", message: "Password does not meet all requirements.", failures: pw.failures },
      { status: 400 },
    );
  if (password !== (body.confirm ?? ""))
    return Response.json(
      { error: "mismatch", message: "Passwords do not match." },
      { status: 400 },
    );

  const db = getDb();
  const { ip, userAgent } = requestContext();
  const now = new Date();
  const found = await db
    .select()
    .from(passwordResets)
    .where(
      and(
        eq(passwordResets.tokenHash, sha256Hex(token)),
        isNull(passwordResets.consumedAt),
        gt(passwordResets.expiresAt, now),
      ),
    )
    .limit(1);
  const pr = found[0];
  if (!pr)
    return Response.json(
      {
        error: "invalid_token",
        message: "This reset link is invalid or has expired. Request a new one.",
      },
      { status: 400 },
    );

  await db.transaction(async (tx) => {
    await tx
      .update(passwordResets)
      .set({ consumedAt: now })
      .where(eq(passwordResets.id, pr.id));
    await tx
      .update(users)
      .set({ passwordHash: hashPassword(password), updatedAt: now })
      .where(eq(users.id, pr.userId));
  });
  // Revoke every session (all devices) — the resetter signs in fresh.
  const revoked = await revokeAllUserSessions(pr.userId);
  await recordSecurityEvent({
    userId: pr.userId,
    eventType: SECURITY_EVENTS.passwordChanged,
    ipAddress: ip,
    userAgent,
    metadata: `sessions_revoked=${revoked}`,
  });
  await recordAudit({
    actorUserId: pr.userId,
    action: "account.password_changed",
    resourceType: "user",
    resourceId: pr.userId,
  });
  const user = (
    await db.select().from(users).where(eq(users.id, pr.userId)).limit(1)
  )[0];
  if (user) {
    const tpl = passwordChangedTemplate(new Date().toUTCString());
    await dispatchEmail({
      userId: user.id,
      to: user.email,
      message: tpl,
      eventKey: "password_changed",
    });
  }
  return Response.json({ ok: true });
}
