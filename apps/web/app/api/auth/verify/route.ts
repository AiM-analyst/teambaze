/**
 * POST /api/auth/verify — consume a 6-digit OTP or email link token.
 * Body: { email, code } for OTP, or { token } for link. Single-use, 15-min.
 * On success: email_verified_at set, credential consumed, sessions untouched
 * (new user has none yet), welcome email queued.
 */
import { and, eq, gt, isNull } from "drizzle-orm";
import {
  getDb,
  users,
  verificationTokens,
} from "@teambaze/database";
import {
  SECURITY_EVENTS,
  isValidEmail,
  normalizeEmail,
  sha256Hex,
  tokensMatch,
} from "@teambaze/auth";
import { dispatchEmail } from "../../../../lib/email";
import {
  countRecentEvents,
  recordAudit,
  recordSecurityEvent,
  requestContext,
} from "../../../../lib/auth";

/**
 * Wrong-code throttle. A 6-digit OTP lives for 15 minutes; without a cap it
 * is a 10⁶-space brute force. Five failures per account (or IP) in the
 * cooldown window locks further attempts and forces a fresh code.
 */
const OTP_MAX_FAILURES = 5;
const OTP_FAILURE_WINDOW_MS = 15 * 60 * 1000;
import { welcomeEmailTemplate } from "@teambaze/notifications";

export const dynamic = "force-dynamic";

export async function POST(req: Request): Promise<Response> {
  let body: { email?: string; code?: string; token?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return Response.json({ error: "invalid_request" }, { status: 400 });
  }
  const db = getDb();
  const { ip, userAgent } = requestContext();
  const now = new Date();

  if (body.token) {
    // Link flow: find unconsumed, unexpired link token by hash.
    const hash = sha256Hex(body.token.trim());
    const found = await db
      .select()
      .from(verificationTokens)
      .where(
        and(
          eq(verificationTokens.tokenHash, hash),
          eq(verificationTokens.purpose, "email_verification_link"),
          isNull(verificationTokens.consumedAt),
          gt(verificationTokens.expiresAt, now),
        ),
      )
      .limit(1);
    const vt = found[0];
    if (!vt || !vt.userId)
      return Response.json(
        { error: "invalid_code", message: "This link is invalid or has expired. Request a new one." },
        { status: 400 },
      );
    return consume(db, vt.id, vt.userId, ip, userAgent);
  }

  const email = normalizeEmail(body.email ?? "");
  const code = (body.code ?? "").replace(/\D/g, "");
  if (!isValidEmail(email) || code.length !== 6)
    return Response.json(
      { error: "invalid_code", message: "Enter the 6-digit code from your email." },
      { status: 400 },
    );
  const user = (
    await db.select().from(users).where(eq(users.normalizedEmail, email)).limit(1)
  )[0];
  if (!user)
    return Response.json(
      { error: "invalid_code", message: "That code isn't valid. Check it and try again." },
      { status: 400 },
    );
  if (user.emailVerifiedAt)
    return Response.json({ ok: true, already: true });

  // Throttle wrong codes per account and per IP before touching any token.
  const [accountFailures, ipFailures] = await Promise.all([
    countRecentEvents({
      userId: user.id,
      eventType: SECURITY_EVENTS.otpFailed,
      windowMs: OTP_FAILURE_WINDOW_MS,
    }),
    countRecentEvents({
      ip,
      eventType: SECURITY_EVENTS.otpFailed,
      windowMs: OTP_FAILURE_WINDOW_MS,
    }),
  ]);
  if (accountFailures >= OTP_MAX_FAILURES || ipFailures >= OTP_MAX_FAILURES * 4) {
    await recordSecurityEvent({
      userId: user.id,
      eventType: SECURITY_EVENTS.otpLocked,
      ipAddress: ip,
      userAgent,
    });
    return Response.json(
      {
        error: "too_many_attempts",
        message:
          "Too many incorrect codes. Request a new code and try again in a few minutes.",
        retryAfter: Math.ceil(OTP_FAILURE_WINDOW_MS / 1000),
      },
      { status: 429 },
    );
  }

  // Compare against unconsumed OTP hashes (constant-time per candidate).
  const candidates = await db
    .select()
    .from(verificationTokens)
    .where(
      and(
        eq(verificationTokens.userId, user.id),
        eq(verificationTokens.purpose, "email_verification_otp"),
        isNull(verificationTokens.consumedAt),
        gt(verificationTokens.expiresAt, now),
      ),
    );
  const match = candidates.find((c) => tokensMatch(c.tokenHash, sha256Hex(code)));
  if (!match) {
    await recordSecurityEvent({
      userId: user.id,
      eventType: SECURITY_EVENTS.otpFailed,
      ipAddress: ip,
      userAgent,
      metadata: candidates.length === 0 ? "no_live_code" : "wrong_code",
    });
    // No live token at all = expired, already used, or never issued: say so,
    // because the remedy (request a new code) differs from retyping.
    if (candidates.length === 0) {
      return Response.json(
        {
          error: "expired",
          message:
            "That code has expired or was already used. Request a new one.",
        },
        { status: 400 },
      );
    }
    const remaining = Math.max(
      0,
      OTP_MAX_FAILURES - accountFailures - 1,
    );
    return Response.json(
      {
        error: "invalid_code",
        message: "That code isn't valid. Check it and try again.",
        attemptsRemaining: remaining,
      },
      { status: 400 },
    );
  }
  return consume(db, match.id, user.id, ip, userAgent);
}

async function consume(
  db: ReturnType<typeof getDb>,
  _tokenId: string,
  userId: string,
  ip: string | null,
  userAgent: string | null,
): Promise<Response> {
  // Consume ALL outstanding verification credentials for this user (OTP + link
  // both die on first successful verification) and stamp verified_at atomically.
  await db.transaction(async (tx) => {
    await tx
      .update(verificationTokens)
      .set({ consumedAt: new Date() })
      .where(eq(verificationTokens.userId, userId));
    await tx
      .update(users)
      .set({ emailVerifiedAt: new Date() })
      .where(eq(users.id, userId));
  });
  await recordSecurityEvent({
    userId,
    eventType: SECURITY_EVENTS.emailVerified,
    ipAddress: ip,
    userAgent,
  });
  await recordAudit({
    actorUserId: userId,
    action: "account.email_verified",
    resourceType: "user",
    resourceId: userId,
  });
  const user = (await db.select().from(users).where(eq(users.id, userId)).limit(1))[0];
  if (user) {
    const tpl = welcomeEmailTemplate(user.displayName);
    await dispatchEmail({ userId, to: user.email, message: tpl, eventKey: "welcome" });
  }
  return Response.json({ ok: true });
}
