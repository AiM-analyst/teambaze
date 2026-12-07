/**
 * GET /api/auth/session/reset?next=/overview
 *
 * Clears a session cookie the server has already rejected, then sends the
 * user to sign in.
 *
 * Why this exists: middleware only checks that the `tb_session` cookie is
 * PRESENT (it runs on the Edge and cannot query the database). When the
 * cookie is stale — expired, revoked, or left over from a database that has
 * since been reset — the server-side check fails and redirects to /sign-in,
 * but middleware sees the cookie and bounces straight back to /overview.
 * That is an infinite redirect the browser reports as
 * ERR_TOO_MANY_REDIRECTS, and the user can never reach the page that would
 * clear the cookie.
 *
 * This handler is the escape hatch: it is a Route Handler, so it CAN delete
 * the cookie, and it lives under /api/ which the middleware matcher does not
 * cover — so it cannot itself be redirected.
 */
import { SESSION_COOKIE } from "@teambaze/auth";
import { cookies } from "next/headers";
import { clearSessionCookieHeader, isSafeNext } from "../../../../../lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req: Request): Promise<Response> {
  const params = new URL(req.url).searchParams;
  const requested = params.get("next");
  const next = isSafeNext(requested) ? requested! : "/overview";

  // Best-effort: drop the cookie value from this request too, so anything
  // downstream in the same render sees no session.
  cookies().delete(SESSION_COOKIE);

  const url = new URL("/sign-in", req.url);
  url.searchParams.set("next", next);
  return new Response(null, {
    status: 303,
    headers: {
      Location: url.pathname + url.search,
      "Set-Cookie": clearSessionCookieHeader(),
      "Cache-Control": "no-store",
    },
  });
}
