/** POST /api/auth/signout — revoke current session, clear cookie. */
import { SESSION_COOKIE } from "@teambaze/auth";
import { cookies } from "next/headers";
import {
  clearSessionCookieHeader,
  revokeSessionByToken,
} from "../../../../lib/auth";

export const dynamic = "force-dynamic";

export async function POST(): Promise<Response> {
  const token = cookies().get(SESSION_COOKIE)?.value;
  if (token) await revokeSessionByToken(token);
  return Response.json(
    { ok: true },
    { headers: { "Set-Cookie": clearSessionCookieHeader() } },
  );
}
