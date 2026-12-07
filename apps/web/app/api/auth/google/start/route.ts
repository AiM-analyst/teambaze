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
import { NextResponse } from "next/server";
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
import { isSafeNext } from "../../../../../lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req: Request): Promise<Response> {
  const url = new URL(req.url);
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
  res.headers.set("Cache-Control", "no-store");
  return res;
}
