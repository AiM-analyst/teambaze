/**
 * Route protection: dashboard + club-admin surfaces require an active
 * session cookie; auth pages bounce signed-in users to /overview.
 * Cookie presence is a fast gate only — handlers re-validate server-side.
 */
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Mirrors SESSION_COOKIE from @teambaze/auth. Importing that package here
// would pull node:crypto into the Edge runtime, so the value is duplicated.
const SESSION_COOKIE = process.env.SESSION_COOKIE_NAME ?? "tb_session";

const PROTECTED_PREFIXES = [
  "/overview",
  "/coach",
  "/members",
  "/teams",
  "/fixtures",
  "/calendar",
  "/seasons",
  "/payments",
  "/reports",
  "/website",
  "/settings",
  "/ask-ai",
];

const AUTH_PAGES = [
  "/sign-in",
  "/sign-up",
  "/verify-email",
  "/forgot-password",
  "/reset-password",
];

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const hasSession = req.cookies.has(SESSION_COOKIE);

  const isProtected = PROTECTED_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );
  if (isProtected && !hasSession) {
    const url = req.nextUrl.clone();
    url.pathname = "/sign-in";
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  // Bounce signed-in users away from auth pages — but only when they were
  // not sent here deliberately. A server-side redirect to /sign-in (stale
  // session, expired cookie) carries ?next=; honouring it prevents the
  // /overview → /sign-in → /overview loop that shows as ERR_TOO_MANY_REDIRECTS.
  const sentHere = req.nextUrl.searchParams.has("next");
  if (hasSession && AUTH_PAGES.includes(pathname) && !sentHere) {
    const url = req.nextUrl.clone();
    url.pathname = "/overview";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/overview/:path*",
    "/coach/:path*",
    "/members/:path*",
    "/teams/:path*",
    "/fixtures/:path*",
    "/calendar/:path*",
    "/seasons/:path*",
    "/payments/:path*",
    "/reports/:path*",
    "/website/:path*",
    "/settings/:path*",
    "/ask-ai/:path*",
    "/sign-in",
    "/sign-up",
    "/verify-email",
    "/forgot-password",
    "/reset-password",
  ],
};
