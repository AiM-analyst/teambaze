/**
 * POST /api/auth/mfa/enroll/verify — activate MFA with the first valid code.
 *
 * Body: { code }. On success MFA is enabled and the recovery codes are
 * returned — the only time they ever exist in plaintext.
 */
import { getCurrentUser, recordAudit, recordSecurityEvent } from "../../../../../../lib/auth";
import { confirmEnrollment } from "../../../../../../lib/mfa";

export const dynamic = "force-dynamic";

export async function POST(req: Request): Promise<Response> {
  const session = await getCurrentUser();
  if (!session) return Response.json({ error: "unauthenticated" }, { status: 401 });

  let body: { code?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return Response.json({ error: "invalid_request" }, { status: 400 });
  }
  const code = (body.code ?? "").replace(/\D/g, "");
  if (code.length !== 6) {
    return Response.json(
      { error: "invalid_code", message: "Enter the 6-digit code from your authenticator app." },
      { status: 400 },
    );
  }

  const result = await confirmEnrollment(session.user.id, code);
  if (!result.ok) {
    if (result.code === "invalid_code") {
      await recordSecurityEvent({
        userId: session.user.id,
        eventType: "mfa_enrollment_failed",
      });
      return Response.json(
        {
          error: "invalid_code",
          message:
            "That code didn't match. Check your authenticator app and try again — codes rotate every 30 seconds.",
        },
        { status: 400 },
      );
    }
    return Response.json({ error: result.code }, { status: 409 });
  }

  await recordSecurityEvent({
    userId: session.user.id,
    eventType: "mfa_enrolled",
  });
  await recordAudit({
    actorUserId: session.user.id,
    action: "account.mfa_enabled",
    resourceType: "user",
    resourceId: session.user.id,
  });

  return Response.json(
    {
      ok: true,
      recoveryCodes: result.recoveryCodes,
      message:
        "Two-factor authentication is on. Store these recovery codes somewhere safe — each works once and they will not be shown again.",
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
