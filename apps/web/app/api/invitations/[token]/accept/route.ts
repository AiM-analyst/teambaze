/** Accept a genuine invitation. Creates pending membership, never a role grant. */
import { acceptClubInvitation, getDb } from "@teambaze/database";
import { getCurrentUser } from "../../../../../lib/auth";

export const dynamic = "force-dynamic";
interface RouteParams { params: { token: string } }

export async function POST(_req: Request, { params }: RouteParams): Promise<Response> {
  const session = await getCurrentUser();
  if (!session) return Response.json({ error: "unauthenticated" }, { status: 401 });
  if (!session.user.emailVerifiedAt) return Response.json({ error: "email_unverified" }, { status: 403 });
  const result = await acceptClubInvitation(getDb(), {
    token: params.token,
    userId: session.user.id,
    email: session.user.email,
  });
  if (!result.ok) return Response.json({ error: "invalid_invitation" }, { status: 404 });
  return Response.json({ ok: true, ...result.value });
}
