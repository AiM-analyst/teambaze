/**
 * GET /api/auth/google/start — begin the Google authorization-code flow.
 *
 * Sets three short-lived httpOnly cookies, then hands off to Google:
 * - `tb_oauth_state`    — random, single-use, compared in the callback
 * - `tb_oauth_verifier` — PKCE verifier (never leaves the server cookie jar)
 * - `tb_oauth_next`     — sanitised post-login destination
 *
 * If Google is not configured the route sends the user back to sign-in with a
 * code — never with a half-built redirect to an empty client_id.
 */
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { externalIdentities, getDb } from "@teambaze/database";
import {
  OAUTH_COOKIES,
  OAUTH_ERRORS,
  createOAuthState,
  createPkcePair,
  googleAuthorizationUrl,
  googleConfig,
  oauthCookie,
  signInErrorUrl,
  isGoogleConfigured,
} from "@teambaze/auth";
import { getCurrentUser, isSafeNext } from "../../../../../lib/auth";

export const dynamic = "force-dynamic";

const DELETE_PENDING_COOKIE = "tb_account_delete_pending";
const DELETE_INTENT_COOKIE = "tb_oauth_delete_intent";

function clearDeletePendingCookie(): string {
  return `${DELETE_PENDING_COOKIE}=; Path=/api/auth; HttpOnly; SameSite=Lax; Max-Age=0`;
}

export async function GET(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const deleteIntent = url.searchParams.get("intent") === "account-delete";
  if (deleteIntent) {
    const session = await getCurrentUser();
    const pending = cookies().get(DELETE_PENDING_COOKIE)?.value;
    if (!session || pending !== "DELETE") {
      const response = NextResponse.redirect(new URL("/settings?section=security&delete_error=confirmation_required", req.url));
      response.headers.append("Set-Cookie", clearDeletePendingCookie());
      return response;
    }
    const [identity] = await getDb()
      .select({ id: externalIdentities.id })
      .from(externalIdentities)
      .where(and(eq(externalIdentities.userId, session.user.id), eq(externalIdentities.provider, "google")))
      .limit(1);
    if (!identity) {
      const response = NextResponse.redirect(new URL("/settings?section=security&delete_error=google_not_linked", req.url));
      response.headers.append("Set-Cookie", clearDeletePendingCookie());
      return response;
    }
  }
  const next = url.searchParams.get("next");
  const safeNext = isSafeNext(next) ? next! : "";

  if (!isGoogleConfigured()) {
    return NextResponse.redirect(
      new URL(signInErrorUrl(OAUTH_ERRORS.unavailable, safeNext), req.url),
    );
  }
  const config = googleConfig();
  if (!config) {
    return NextResponse.redirect(
      new URL(signInErrorUrl(OAUTH_ERRORS.unavailable, safeNext), req.url),
    );
  }

  const state = createOAuthState();
  const { verifier, challenge } = createPkcePair();
  const authorizeUrl = googleAuthorizationUrl({
    config,
    state,
    codeChallenge: challenge,
    loginHint: url.searchParams.get("email") ?? undefined,
  });

  const res = NextResponse.redirect(authorizeUrl);
  const isProduction = process.env.NODE_ENV === "production";
  res.headers.append("Set-Cookie", oauthCookie(OAUTH_COOKIES.state, state, isProduction));
  res.headers.append(
    "Set-Cookie",
    oauthCookie(OAUTH_COOKIES.verifier, verifier, isProduction),
  );
  res.headers.append(
    "Set-Cookie",
    oauthCookie(OAUTH_COOKIES.next, safeNext, isProduction),
  );
  if (deleteIntent) {
    res.headers.append(
      "Set-Cookie",
      oauthCookie(DELETE_INTENT_COOKIE, "account-delete", isProduction),
    );
  }
  res.headers.set("Cache-Control", "no-store");
  return res;
}
