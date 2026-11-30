/**
 * POST /api/auth/signin — credential authentication (server-only).
 * Generic errors (no enumeration), server-side lockout, session cookie.
 */
import { and, eq } from "drizzle-orm";
import {
  clubMemberships,
  getDb,
  users,
} from "@teambaze/database";
import {
  SECURITY_EVENTS,
  isValidEmail,
  maskEmail,
  normalizeEmail,
  verifyPassword,
} from "@teambaze/auth";
import {
  checkAccountLockout,
  checkIpLockout,
  createSession,
  isSafeNext,
  recordSecurityEvent,
  requestContext,
  sessionCookieHeader,
} from "../../../../lib/auth";

export const dynamic = "force-dynamic";

const GENERIC = "Incorrect email or password. Please verify your credentials or reset your password.";

export async function POST(req: Request): Promise<Response> {
  let body: { email?: string; password?: string; remember?: boolean; next?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return Response.json({ error: "invalid_request" }, { status: 400 });
  }
  const email = normalizeEmail(body.email ?? "");
  const password = body.password ?? "";
  const remember = body.remember === true;
  if (!isValidEmail(email) || password.length === 0)
    return Response.json({ error: "invalid_credentials", message: GENERIC }, { status: 401 });

  const { ip, userAgent } = requestContext();
  if (await checkIpLockout(ip))
    return Response.json(
      {
        error: "locked",
        message: "Too many attempts. Please wait 15 minutes and try again.",
      },
      { status: 429 },
    );

  const db = getDb();
  const found = await db
    .select()
    .from(users)
    .where(eq(users.normalizedEmail, email))
    .limit(1);
  const user = found[0] ?? null;

  if (!user || !user.passwordHash) {
    await recordSecurityEvent({
      userId: user?.id ?? null,
      eventType: SECURITY_EVENTS.loginFailed,
      ipAddress: ip,
      userAgent,
      metadata: "unknown_account_or_no_password",
    });
    return Response.json({ error: "invalid_credentials", message: GENERIC }, { status: 401 });
  }

  const lockout = await checkAccountLockout(user.id);
  if (lockout.locked)
    return Response.json(
      {
        error: "locked",
        message: "Too many attempts. Please wait 15 minutes and try again.",
        attemptsRemaining: 0,
      },
      { status: 423 },
    );

  if (!verifyPassword(password, user.passwordHash)) {
    await recordSecurityEvent({
      userId: user.id,
      eventType: SECURITY_EVENTS.loginFailed,
      ipAddress: ip,
      userAgent,
    });
    const remaining = Math.max(0, lockout.attemptsRemaining - 1);
    return Response.json(
      {
        error: "invalid_credentials",
        message: GENERIC,
        attemptsRemaining: remaining,
      },
      { status: 401 },
    );
  }

  if (user.accountStatus !== "active" || user.deletedAt) {
    await recordSecurityEvent({
      userId: user.id,
      eventType: SECURITY_EVENTS.loginFailed,
      ipAddress: ip,
      userAgent,
      metadata: "account_unavailable",
    });
    return Response.json(
      {
        error: "account_unavailable",
        message: "This account is currently unavailable. Contact support for help.",
      },
      { status: 403 },
    );
  }

  if (!user.emailVerifiedAt) {
    await recordSecurityEvent({
      userId: user.id,
      eventType: SECURITY_EVENTS.loginFailed,
      ipAddress: ip,
      userAgent,
      metadata: "email_unverified",
    });
    return Response.json(
      {
        error: "unverified",
        message: "Please verify your email address to continue.",
        email: maskEmail(email),
      },
      { status: 403 },
    );
  }

  const { token } = await createSession(user.id, remember, {
    ipAddress: ip,
    userAgent,
  });
  await recordSecurityEvent({
    userId: user.id,
    eventType: SECURITY_EVENTS.loginSuccess,
    ipAddress: ip,
    userAgent,
  });
  await db
    .update(users)
    .set({ lastLoginAt: new Date() })
    .where(eq(users.id, user.id));

  const memberships = await db
    .select({ id: clubMemberships.id })
    .from(clubMemberships)
    .where(
      and(
        eq(clubMemberships.userId, user.id),
        eq(clubMemberships.membershipStatus, "active"),
      ),
    )
    .limit(2);

  const fallback = memberships.length > 0 ? "/overview" : "/welcome";
  const next = isSafeNext(body.next) ? body.next! : fallback;

  return Response.json(
    { ok: true, next },
    {
      status: 200,
      headers: { "Set-Cookie": sessionCookieHeader(token, remember) },
    },
  );
}
