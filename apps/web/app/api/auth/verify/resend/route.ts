/**
 * POST /api/auth/verify/resend — reissue OTP + link. Server-enforced
 * cooldown (60s) + generic responses. Invalidates prior credentials.
 */
import { and, desc, eq, isNull } from "drizzle-orm";
import { getDb, users, verificationTokens } from "@teambaze/database";
import {
  AUTH_TTL,
  isValidEmail,
  normalizeEmail,
  generateOtp,
  generateToken,
  resendRetryAfter,
  sha256Hex,
} from "@teambaze/auth";
import { dispatchEmail, verifyLinkFor } from "../../../../../lib/email";
import { recordAudit } from "../../../../../lib/auth";
import { verifyEmailTemplate } from "@teambaze/notifications";

export const dynamic = "force-dynamic";

export async function POST(req: Request): Promise<Response> {
  let body: { email?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return Response.json({ error: "invalid_request" }, { status: 400 });
  }
  const email = normalizeEmail(body.email ?? "");
  if (!isValidEmail(email))
    return Response.json({ error: "invalid_email" }, { status: 400 });
  const db = getDb();
  const user = (
    await db.select().from(users).where(eq(users.normalizedEmail, email)).limit(1)
  )[0];
  // Generic: don't reveal whether the account exists or is verified.
  if (!user || user.emailVerifiedAt)
    return Response.json({ ok: true, retryAfter: 60 });

  const latest = await db
    .select({ createdAt: verificationTokens.createdAt })
    .from(verificationTokens)
    .where(eq(verificationTokens.userId, user.id))
    .orderBy(desc(verificationTokens.createdAt))
    .limit(1);
  const wait = resendRetryAfter(
    latest[0] ? new Date(latest[0].createdAt) : null,
  );
  if (wait > 0)
    return Response.json(
      { error: "cooldown", message: `Wait ${wait}s before requesting another code.`, retryAfter: wait },
      { status: 429 },
    );

  // Invalidate priors, issue fresh pair.
  await db
    .update(verificationTokens)
    .set({ consumedAt: new Date() })
    .where(
      and(
        eq(verificationTokens.userId, user.id),
        isNull(verificationTokens.consumedAt),
      ),
    );
  const otp = generateOtp();
  const linkToken = generateToken(32);
  const expiresAt = new Date(Date.now() + AUTH_TTL.verificationMs);
  await db.insert(verificationTokens).values([
    { userId: user.id, purpose: "email_verification_otp", tokenHash: sha256Hex(otp), expiresAt },
    { userId: user.id, purpose: "email_verification_link", tokenHash: sha256Hex(linkToken), expiresAt },
  ]);
  await recordAudit({
    actorUserId: user.id,
    action: "account.verification_resent",
    resourceType: "user",
    resourceId: user.id,
  });
  const tpl = verifyEmailTemplate({
    name: user.displayName,
    code: otp,
    link: verifyLinkFor(linkToken),
    expiresMinutes: Math.round(AUTH_TTL.verificationMs / 60000),
  });
  const r = await dispatchEmail({
    userId: user.id,
    to: user.email,
    message: tpl,
    eventKey: "email_verification",
  });
  return Response.json({
    ok: true,
    retryAfter: Math.ceil(AUTH_TTL.resendCooldownMs / 1000),
    emailSent: r.sent,
    emailError: r.sent ? null : r.error,
  });
}
