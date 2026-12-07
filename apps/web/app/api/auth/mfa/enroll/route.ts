/**
 * POST /api/auth/mfa/enroll — start TOTP enrollment for the signed-in user.
 *
 * Returns the otpauth URI and the secret in grouped form so any authenticator
 * app can be used. The secret is stored **sealed** and MFA stays disabled
 * until `…/enroll/verify` proves a code.
 *
 * The secret is returned exactly once here; it is never returned again, never
 * logged, and never included in an audit row.
 */
import { getCurrentUser, recordSecurityEvent } from "../../../../../lib/auth";
import { beginEnrollment, mfaAvailable } from "../../../../../lib/mfa";
import { enrollmentQr } from "../../../../../lib/qr";

export const dynamic = "force-dynamic";

export async function POST(): Promise<Response> {
  const session = await getCurrentUser();
  if (!session) {
    return Response.json({ error: "unauthenticated" }, { status: 401 });
  }
  if (!mfaAvailable()) {
    return Response.json(
      {
        error: "mfa_unavailable",
        message: "MFA is not configured on this deployment (MFA_SECRET_KEY is missing).",
      },
      { status: 503 },
    );
  }

  const result = await beginEnrollment(session.user.id, session.user.email);
  if (!result.ok) {
    if (result.code === "already_enabled") {
      return Response.json(
        {
          error: "already_enabled",
          message: "Two-factor authentication is already enabled. Disable it first to re-enrol.",
        },
        { status: 409 },
      );
    }
    return Response.json({ error: result.code }, { status: 503 });
  }

  await recordSecurityEvent({
    userId: session.user.id,
    eventType: "mfa_enrollment_started",
  });

  // QR is a convenience layer over the same URI. If rendering fails, the
  // response still carries the secret for manual entry and `qr` is null.
  const qr = await enrollmentQr(result.uri);

  return Response.json(
    {
      ok: true,
      otpauthUri: result.uri,
      secret: result.displaySecret,
      qr: qr.dataUrl,
      qrError: qr.error,
      next: "verify",
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
