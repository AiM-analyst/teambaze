/**
 * GET /api/auth/google/callback — finish the Google flow.
 *
 * Order of checks: state → token exchange → userinfo → linking decision →
 * session. Every failure redirects to /sign-in with one of our own error
 * codes; no provider text, token or email is ever put in the URL.
 *
 * Linking policy (deliberate, and the reason this route is not a one-liner):
 * - an existing (provider, subject) link always signs that user in;
 * - a Google email matching a local account is linked **only** when Google
 *   asserts `email_verified === true` — an unverified claim never merges;
 * - otherwise a new central account is created (no club roles, ever).
 */
import { and, eq, isNull } from "drizzle-orm";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  clubs,
  clubMemberships,
  externalIdentities,
  getMembershipRoles,
  getDb,
  users,
} from "@teambaze/database";
import {
  GOOGLE_TOKEN_ENDPOINT,
  GOOGLE_USERINFO_ENDPOINT,
  OAUTH_COOKIES,
  OAUTH_ERRORS,
  OAuthErrorCode,
  SECURITY_EVENTS,
  decideOAuthOutcome,
  googleConfig,
  normalizeEmail,
  parseGoogleTokenResponse,
  parseGoogleUserinfo,
  signInErrorUrl,
  stateMatches,
} from "@teambaze/auth";
import { welcomeEmailTemplate } from "@teambaze/notifications";
import {
  clearSessionCookieHeader,
  createSession,
  getCurrentUser,
  isSafeNext,
  recordAudit,
  recordSecurityEvent,
  requestContext,
  sessionCookieHeader,
} from "../../../../../lib/auth";
import { dispatchEmail } from "../../../../../lib/email";
import { deactivateAccount } from "../../../../../lib/account-deletion";
import { reactivateDeletedAccount } from "../../../../../lib/account-recovery";
import { isFanOnlyAccess } from "../../../../../lib/fan-access";

export const dynamic = "force-dynamic";

const DELETE_PENDING_COOKIE = "tb_account_delete_pending";
const DELETE_INTENT_COOKIE = "tb_oauth_delete_intent";

function back(req: Request, code: OAuthErrorCode, next?: string | null): NextResponse {
  const res = NextResponse.redirect(new URL(signInErrorUrl(code, next ?? undefined), req.url));
  for (const name of Object.values(OAUTH_COOKIES)) {
    res.headers.append("Set-Cookie", clearCookie(name));
  }
  res.headers.append("Set-Cookie", clearDeleteCookie(DELETE_PENDING_COOKIE, "/api/auth"));
  res.headers.append("Set-Cookie", clearDeleteCookie(DELETE_INTENT_COOKIE, "/api/auth/google"));
  return res;
}

function clearCookie(name: string): string {
  return `${name}=; Path=/api/auth/google; HttpOnly; SameSite=Lax; Max-Age=0`;
}

function clearDeleteCookie(name: string, path: string): string {
  return `${name}=; Path=${path}; HttpOnly; SameSite=Lax; Max-Age=0`;
}

function finishDeleteCookies(res: NextResponse): void {
  for (const name of Object.values(OAUTH_COOKIES)) {
    res.headers.append("Set-Cookie", clearCookie(name));
  }
  res.headers.append("Set-Cookie", clearDeleteCookie(DELETE_PENDING_COOKIE, "/api/auth"));
  res.headers.append("Set-Cookie", clearDeleteCookie(DELETE_INTENT_COOKIE, "/api/auth/google"));
}

export async function GET(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const jar = cookies();
  const cookieNext = jar.get(OAUTH_COOKIES.next)?.value ?? "";
  const safeNext = isSafeNext(cookieNext) ? cookieNext : "";

  const config = googleConfig();
  if (!config) return back(req, OAUTH_ERRORS.unavailable, safeNext);

  // 1. Provider-side cancellation / error.
  const providerError = url.searchParams.get("error");
  if (providerError) {
    const code =
      providerError === "access_denied" ? OAUTH_ERRORS.cancelled : OAUTH_ERRORS.exchange;
    await recordSecurityEvent({
      userId: null,
      eventType: SECURITY_EVENTS.oauthRejected,
      ...requestContext(),
      metadata: `google:${providerError}`,
    });
    return back(req, code, safeNext);
  }

  // 2. State: single-use, bound to this browser's cookie.
  const returnedState = url.searchParams.get("state");
  const cookieState = jar.get(OAUTH_COOKIES.state)?.value ?? null;
  if (!stateMatches(cookieState, returnedState)) {
    await recordSecurityEvent({
      userId: null,
      eventType: SECURITY_EVENTS.oauthRejected,
      ...requestContext(),
      metadata: "google:state_mismatch",
    });
    return back(req, OAUTH_ERRORS.state, safeNext);
  }

  const code = url.searchParams.get("code");
  const verifier = jar.get(OAUTH_COOKIES.verifier)?.value ?? "";
  if (!code || !verifier) return back(req, OAUTH_ERRORS.exchange, safeNext);

  // 3. Token exchange (server-to-server; the secret never reaches the browser).
  let tokenResult;
  try {
    const tokenRes = await fetch(GOOGLE_TOKEN_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: config.clientId,
        client_secret: config.clientSecret,
        code,
        grant_type: "authorization_code",
        redirect_uri: config.redirectUri,
        code_verifier: verifier,
      }),
      cache: "no-store",
    });
    const body = await tokenRes.json().catch(() => null);
    tokenResult = parseGoogleTokenResponse(tokenRes.status, body);
  } catch {
    tokenResult = { ok: false as const, error: "network_error" };
  }
  if (!tokenResult.ok) {
    await recordSecurityEvent({
      userId: null,
      eventType: SECURITY_EVENTS.oauthRejected,
      ...requestContext(),
      metadata: `google:exchange_failed:${tokenResult.error}`.slice(0, 200),
    });
    return back(req, OAUTH_ERRORS.exchange, safeNext);
  }

  // 4. Identity.
  let identityResult;
  try {
    const infoRes = await fetch(GOOGLE_USERINFO_ENDPOINT, {
      headers: { Authorization: `Bearer ${tokenResult.token.accessToken}` },
      cache: "no-store",
    });
    const body = await infoRes.json().catch(() => null);
    identityResult = infoRes.ok
      ? parseGoogleUserinfo(body)
      : ({ ok: false as const, error: `http_${infoRes.status}` });
  } catch {
    identityResult = { ok: false as const, error: "network_error" };
  }
  if (!identityResult.ok) {
    await recordSecurityEvent({
      userId: null,
      eventType: SECURITY_EVENTS.oauthRejected,
      ...requestContext(),
      metadata: `google:userinfo_failed:${identityResult.error}`.slice(0, 200),
    });
    return back(req, OAUTH_ERRORS.userinfo, safeNext);
  }
  const identity = identityResult.identity;

  // 5. Linking decision.
  const db = getDb();
  const { ip, userAgent } = requestContext();
  const email = normalizeEmail(identity.email);

  // OAuth-only accounts can confirm deletion by re-authenticating with the
  // same linked Google subject. Never delete if another Google account was
  // selected in the provider dialog.
  if (jar.get(DELETE_INTENT_COOKIE)?.value === "account-delete") {
    const current = await getCurrentUser();
    const pending = jar.get(DELETE_PENDING_COOKIE)?.value;
    const [linked] = current && pending === "DELETE"
      ? await db
        .select({ id: externalIdentities.id })
        .from(externalIdentities)
        .where(and(
          eq(externalIdentities.userId, current.user.id),
          eq(externalIdentities.provider, "google"),
          eq(externalIdentities.providerSubject, identity.subject),
        ))
        .limit(1)
      : [];

    if (!current || !linked || !identity.emailVerified) {
      await recordSecurityEvent({
        userId: current?.user.id ?? null,
        eventType: SECURITY_EVENTS.oauthRejected,
        ipAddress: ip,
        userAgent,
        metadata: "google:account_delete_reauth_mismatch",
      });
      const response = NextResponse.redirect(new URL("/settings?section=security&delete_error=google_mismatch", req.url));
      finishDeleteCookies(response);
      return response;
    }

    await deactivateAccount(current.user.id);
    await recordSecurityEvent({
      userId: current.user.id,
      eventType: "account_deleted",
      ipAddress: ip,
      userAgent,
      metadata: "google_reauthentication",
    });
    await recordAudit({
      actorUserId: current.user.id,
      action: "account.deleted",
      resourceType: "user",
      resourceId: current.user.id,
      metadata: { provider: "google" },
    });
    const response = NextResponse.redirect(new URL("/sign-in?account_deleted=1", req.url));
    finishDeleteCookies(response);
    response.headers.append("Set-Cookie", clearSessionCookieHeader());
    response.headers.set("Cache-Control", "no-store");
    return response;
  }

  const [link] = await db
    .select({ userId: externalIdentities.userId })
    .from(externalIdentities)
    .where(
      and(
        eq(externalIdentities.provider, "google"),
        eq(externalIdentities.providerSubject, identity.subject),
      ),
    )
    .limit(1);

  const [localUser] = await db
    .select()
    .from(users)
    .where(eq(users.normalizedEmail, email))
    .limit(1);

  const decision = decideOAuthOutcome({
    hasIdentityLink: Boolean(link),
    localUserExists: Boolean(localUser),
    googleEmailVerified: identity.emailVerified,
  });

  let userId: string;
  let isNewAccount = false;

  if (decision.action === "reject") {
    await recordSecurityEvent({
      userId: localUser?.id ?? null,
      eventType: SECURITY_EVENTS.oauthRejected,
      ipAddress: ip,
      userAgent,
      metadata: `google:${decision.reason}`,
    });
    return back(req, OAUTH_ERRORS.unverified, safeNext);
  }

  if (decision.action === "sign_in") {
    userId = link!.userId;
  } else if (decision.action === "link_and_sign_in") {
    userId = localUser!.id;
    await db
      .insert(externalIdentities)
      .values({
        userId,
        provider: "google",
        providerSubject: identity.subject,
        providerEmail: email,
      })
      .onConflictDoNothing();
    await recordSecurityEvent({
      userId,
      eventType: SECURITY_EVENTS.oauthAccountLinked,
      ipAddress: ip,
      userAgent,
      metadata: "google:verified_email_match",
    });
  } else {
    // New account. The unique index on normalized_email makes this race-safe:
    // a concurrent signup/callback loses the insert and is re-read below.
    const inserted = await db
      .insert(users)
      .values({
        email: identity.email,
        normalizedEmail: email,
        displayName: identity.name ?? identity.email,
        profileImageUrl: identity.picture,
        // Google asserted the address; the local account starts verified.
        emailVerifiedAt: new Date(),
      })
      .onConflictDoNothing()
      .returning({ id: users.id });
    if (inserted[0]) {
      userId = inserted[0].id;
      isNewAccount = true;
      await db
        .insert(externalIdentities)
        .values({
          userId,
          provider: "google",
          providerSubject: identity.subject,
          providerEmail: email,
        })
        .onConflictDoNothing();
      await recordSecurityEvent({
        userId,
        eventType: SECURITY_EVENTS.oauthSignUp,
        ipAddress: ip,
        userAgent,
        metadata: "google:new_account",
      });
      await recordAudit({
        actorUserId: userId,
        action: "account.created_oauth",
        resourceType: "user",
        resourceId: userId,
        metadata: { provider: "google" },
      });
      await dispatchEmail({
        userId,
        to: identity.email,
        message: welcomeEmailTemplate(identity.name),
        eventKey: "welcome",
      });
    } else {
      const [existing] = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.normalizedEmail, email))
        .limit(1);
      if (!existing) return back(req, OAUTH_ERRORS.exchange, safeNext);
      userId = existing.id;
    }
  }

  // 6. Account usability + session.
  let [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (user && (user.deletedAt || user.accountStatus === "deactivated")) {
    await reactivateDeletedAccount({
      userId: user.id,
      displayName: identity.name ?? user.displayName,
      profileImageUrl: identity.picture ?? user.profileImageUrl,
      emailVerifiedAt: new Date(),
    });
    [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    isNewAccount = true;
    await recordSecurityEvent({
      userId,
      eventType: "account.reactivated",
      ipAddress: ip,
      userAgent,
      metadata: "google:deleted_account_reactivated",
    });
  }
  if (!user || user.deletedAt || user.accountStatus !== "active") {
    await recordSecurityEvent({
      userId,
      eventType: SECURITY_EVENTS.loginFailed,
      ipAddress: ip,
      userAgent,
      metadata: "oauth_account_unavailable",
    });
    return back(req, OAUTH_ERRORS.account, safeNext);
  }

  // Google sign-in follows the same public-site-only policy as password sign-in:
  // a Fan audience record must never receive a TeamBaze workspace session.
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
    .orderBy(clubMemberships.createdAt)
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
      metadata: JSON.stringify({ clubId: membershipRoles[0]?.clubId ?? null, provider: "google" }),
    });
    const res = NextResponse.redirect(new URL(`/${membershipRoles[0]?.clubSlug ?? ""}`, req.url));
    finishDeleteCookies(res);
    res.headers.set("Cache-Control", "no-store");
    return res;
  }

  const { token } = await createSession(user.id, false, { ipAddress: ip, userAgent });
  await recordSecurityEvent({
    userId: user.id,
    eventType: SECURITY_EVENTS.oauthSignIn,
    ipAddress: ip,
    userAgent,
    metadata: isNewAccount ? "google:new_session" : "google:returning_session",
  });
  await db
    .update(users)
    .set({ lastLoginAt: new Date(), emailVerifiedAt: user.emailVerifiedAt ?? new Date() })
    .where(and(eq(users.id, user.id), isNull(users.deletedAt)));

  const destination = safeNext || (memberships.length > 0 ? "/overview" : "/welcome");

  const res = NextResponse.redirect(new URL(destination, req.url));
  for (const name of Object.values(OAUTH_COOKIES)) {
    res.headers.append("Set-Cookie", clearCookie(name));
  }
  res.headers.append("Set-Cookie", sessionCookieHeader(token, false));
  res.headers.set("Cache-Control", "no-store");
  return res;
}
