/** Current user's persisted onboarding state. Requires a verified account. */
import { getDb, getOnboardingState } from "@teambaze/database";
import { getCurrentUser } from "../../../../lib/auth";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const session = await getCurrentUser();
  if (!session) return Response.json({ error: "unauthenticated" }, { status: 401 });
  if (!session.user.emailVerifiedAt) return Response.json({ error: "email_unverified" }, { status: 403 });
  const state = await getOnboardingState(getDb(), session.user.id);
  return Response.json({ ok: true, ...state });
}
