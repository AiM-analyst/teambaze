/**
 * POST /api/auth/signin — credential authentication (server-only).
 * Generic errors (no enumeration), server-side lockout, session cookie.
 */
import { and, eq } from "drizzle-orm";
import {
  clubMemberships,
  getDb,
  getMembershipRoles,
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
import {
  MFA_CHALLENGE_COOKIE,
  MFA_CHALLENGE_TTL_MS,
  createChallenge,
} from "../../../../lib/mfa";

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

  // Second factor: when MFA is on, the password step mints a short-lived
  // challenge instead of a session. The session only exists after
  // POST /api/auth/mfa/verify succeeds, so a stolen password alone is useless.
  if (user.mfaEnabled) {
    const challenge = await createChallenge(user.id);
    const ctx = Buffer.from(
      JSON.stringify({ remember, next: isSafeNext(body.next) ? body.next! : "" }),
    ).toString("base64url");
    const res = Response.json(
      {
        ok: true,
        mfaRequired: true,
        email: maskEmail(email),
        message: "Enter the code from your authenticator app to finish signing in.",
      },
      { headers: { "Cache-Control": "no-store" } },
    );
    res.headers.append(
      "Set-Cookie",
      `${MFA_CHALLENGE_COOKIE}=${challenge.token}; Path=/api/auth; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(
        MFA_CHALLENGE_TTL_MS / 1000,
      )}${process.env.NODE_ENV === "production" ? "; Secure" : ""}`,
    );
    res.headers.append(
      "Set-Cookie",
      `tb_mfa_ctx=${ctx}; Path=/api/auth; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(
        MFA_CHALLENGE_TTL_MS / 1000,
      )}${process.env.NODE_ENV === "production" ? "; Secure" : ""}`,
    );
    await recordSecurityEvent({
      userId: user.id,
      eventType: "mfa_challenge_issued",
      ipAddress: ip,
      userAgent,
    });
    return res;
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

  // Role-aware landing: coach-type roles land in the Coach Workspace, plain
  // players in the Player Portal, everyone else in the Club Admin overview.
  // Previously every role landed on /overview, so a player's first screen was
  // the club-admin dashboard — the "player flow looks like the coach flow" bug.
  let fallback = "/welcome";
  if (memberships.length > 0) {
    fallback = "/overview";
    const roles = await getMembershipRoles(db, memberships[0].id);
    if (
      roles.includes("coach") ||
      roles.includes("team_manager")
    ) {
      fallback = "/coach";
    } else if (
      !roles.some((r) =>
        ["club_owner", "club_admin", "finance_officer"].includes(r),
      )
    ) {
      fallback = "/player";
    }
  }
  const next = isSafeNext(body.next) ? body.next! : fallback;

  return Response.json(
    { ok: true, next },
    {
      status: 200,
      headers: { "Set-Cookie": sessionCookieHeader(token, remember) },
    },
  );
}
