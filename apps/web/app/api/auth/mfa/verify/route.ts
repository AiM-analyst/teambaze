/**
 * POST /api/auth/mfa/verify — the second factor during sign-in.
 *
 * Body: { code } for a TOTP code, or { recoveryCode } for a one-time code.
 *
 * The challenge cookie (`tb_mfa`) is the only credential this route trusts:
 * identity comes from the database row it points at, never from the request
 * body. Five failures destroy the challenge and force a fresh password login.
 */
import { and, eq } from "drizzle-orm";
import { cookies } from "next/headers";
import {
  clubs,
  clubMemberships,
  getMembershipRoles,
  getDb,
  users,
} from "@teambaze/database";
import { SECURITY_EVENTS } from "@teambaze/auth";
import {
  createSession,
  countRecentEvents,
  isSafeNext,
  recordSecurityEvent,
  requestContext,
  sessionCookieHeader,
} from "../../../../../lib/auth";
import {
  MFA_CHALLENGE_COOKIE,
  MFA_FAILURE_WINDOW_MS,
  MFA_MAX_FAILURES,
  invalidateChallenge,
  userForChallenge,
  verifyChallenge,
} from "../../../../../lib/mfa";
import { isFanOnlyAccess } from "../../../../../lib/fan-access";

export const dynamic = "force-dynamic";

const CTX_COOKIE = "tb_mfa_ctx";

function clearMfaCookies(res: Response): void {
  res.headers.append("Set-Cookie", `${MFA_CHALLENGE_COOKIE}=; Path=/api/auth; HttpOnly; SameSite=Lax; Max-Age=0`);
  res.headers.append("Set-Cookie", `${CTX_COOKIE}=; Path=/api/auth; HttpOnly; SameSite=Lax; Max-Age=0`);
}

export async function POST(req: Request): Promise<Response> {
  const jar = cookies();
  const token = jar.get(MFA_CHALLENGE_COOKIE)?.value ?? "";
  if (!token) {
    return Response.json(
      {
        error: "challenge_expired",
        message: "This sign-in attempt expired. Please sign in again.",
      },
      { status: 400 },
    );
  }

  let body: { code?: string; recoveryCode?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return Response.json({ error: "invalid_request" }, { status: 400 });
  }
  const code = (body.code ?? "").replace(/\D/g, "");
  const recoveryCode = (body.recoveryCode ?? "").trim();
  if (!code && !recoveryCode) {
    return Response.json(
      { error: "invalid_code", message: "Enter the 6-digit code from your authenticator app." },
      { status: 400 },
    );
  }

  const challenge = await userForChallenge(token);
  if (!challenge) {
    return Response.json(
      {
        error: "challenge_expired",
        message: "This sign-in attempt expired. Please sign in again.",
      },
      { status: 400 },
    );
  }

  const failures = await countRecentEvents({
    userId: challenge.userId,
    eventType: SECURITY_EVENTS.mfaChallengeFailed,
    windowMs: MFA_FAILURE_WINDOW_MS,
  });
  if (failures >= MFA_MAX_FAILURES) {
    await invalidateChallenge(challenge.userId);
    await recordSecurityEvent({
      userId: challenge.userId,
      eventType: SECURITY_EVENTS.mfaChallengeFailed,
      ...requestContext(),
      metadata: "locked",
    });
    return Response.json(
      {
        error: "too_many_attempts",
        message: "Too many incorrect codes. Sign in again in 15 minutes.",
      },
      { status: 429 },
    );
  }

  const result = await verifyChallenge({
    userId: challenge.userId,
    token,
    code: code || undefined,
    recoveryCode: recoveryCode || undefined,
  });

  if (!result.ok) {
    if (result.code === "challenge_expired") {
      return Response.json(
        {
          error: "challenge_expired",
          message: "This sign-in attempt expired. Please sign in again.",
        },
        { status: 400 },
      );
    }
    await recordSecurityEvent({
      userId: challenge.userId,
      eventType: SECURITY_EVENTS.mfaChallengeFailed,
      ...requestContext(),
      metadata: code ? "totp" : "recovery_code",
    });
    const remaining = Math.max(0, MFA_MAX_FAILURES - failures - 1);
    return Response.json(
      {
        error: result.code,
        message: code
          ? "That code isn't valid. Codes rotate every 30 seconds — try the current one."
          : "That recovery code isn't valid or has already been used.",
        attemptsRemaining: remaining,
      },
      { status: 401 },
    );
  }

  if (result.usedRecovery) {
    await recordSecurityEvent({
      userId: challenge.userId,
      eventType: SECURITY_EVENTS.mfaRecoveryUsed,
      ...requestContext(),
    });
  }
  await recordSecurityEvent({
    userId: challenge.userId,
    eventType: SECURITY_EVENTS.mfaChallengePassed,
    ...requestContext(),
  });

  // Restore the deferred sign-in context (remember-me + destination).
  let remember = false;
  let next: string | null = null;
  const ctxRaw = jar.get(CTX_COOKIE)?.value ?? "";
  if (ctxRaw) {
    try {
      const parsed = JSON.parse(Buffer.from(ctxRaw, "base64url").toString("utf8")) as {
        remember?: boolean;
        next?: string;
      };
      remember = parsed.remember === true;
      next = isSafeNext(parsed.next) ? parsed.next! : null;
    } catch {
      // Malformed context is not fatal: defaults apply.
    }
  }

  const db = getDb();
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.id, challenge.userId))
    .limit(1);
  if (!user || user.deletedAt || user.accountStatus !== "active") {
    return Response.json({ error: "account_unavailable" }, { status: 403 });
  }

  const { ip, userAgent } = requestContext();
  const memberships = await db
    .select({
      id: clubMemberships.id,
      membershipType: clubMemberships.membershipType,
      clubId: clubMemberships.clubId,
      clubSlug: clubs.slug,
      clubName: clubs.name,
    })
    .from(clubMemberships)
    .innerJoin(clubs, eq(clubs.id, clubMemberships.clubId))
    .where(
      and(
        eq(clubMemberships.userId, user.id),
        eq(clubMemberships.membershipStatus, "active"),
      ),
    )
    .limit(20);
  const membershipRoles = await Promise.all(
    memberships.map(async (membership) => ({
      ...membership,
      roles: await getMembershipRoles(db, membership.id),
    })),
  );
  if (isFanOnlyAccess(membershipRoles)) {
    await recordSecurityEvent({
      userId: user.id,
      eventType: "fan_public_only",
      ipAddress: ip,
      userAgent,
      metadata: JSON.stringify({ clubId: membershipRoles[0]?.clubId ?? null, via: "mfa" }),
    });
    const response = Response.json(
      {
        error: "fan_public_only",
        message: "Fans use the club's public website for fixtures, teams and updates.",
        publicSiteUrl: membershipRoles[0]?.clubSlug ? `/${membershipRoles[0].clubSlug}` : "/",
      },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
    clearMfaCookies(response);
    return response;
  }
  const { token: sessionToken } = await createSession(user.id, remember, {
    ipAddress: ip,
    userAgent,
  });
  await recordSecurityEvent({
    userId: user.id,
    eventType: SECURITY_EVENTS.loginSuccess,
    ipAddress: ip,
    userAgent,
    metadata: "mfa",
  });
  await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id));

  const destination =
    next ?? (memberships.length > 0 ? "/overview" : "/welcome");

  const res = Response.json({ ok: true, next: destination }, { headers: { "Cache-Control": "no-store" } });
  clearMfaCookies(res);
  res.headers.append("Set-Cookie", sessionCookieHeader(sessionToken, remember));
  return res;
}
