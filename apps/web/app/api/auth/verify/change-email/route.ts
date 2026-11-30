/**
 * POST /api/auth/verify/change-email — swap the pending address before
 * verification (unverified accounts only), reissue credentials.
 */
import { and, eq, isNull } from "drizzle-orm";
import { getDb, users, verificationTokens } from "@teambaze/database";
import {
  AUTH_TTL,
  generateOtp,
  generateToken,
  isValidEmail,
  normalizeEmail,
  sha256Hex,
} from "@teambaze/auth";
import { dispatchEmail, verifyLinkFor } from "../../../../../lib/email";
import { recordAudit } from "../../../../../lib/auth";
import { verifyEmailTemplate } from "@teambaze/notifications";

export const dynamic = "force-dynamic";

export async function POST(req: Request): Promise<Response> {
  let body: { currentEmail?: string; newEmail?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return Response.json({ error: "invalid_request" }, { status: 400 });
  }
  const current = normalizeEmail(body.currentEmail ?? "");
  const next = normalizeEmail(body.newEmail ?? "");
  const rawNext = (body.newEmail ?? "").trim();
  if (!isValidEmail(current) || !isValidEmail(next))
    return Response.json({ error: "invalid_email", message: "Enter a valid email address." }, { status: 400 });
  const db = getDb();
  const user = (
    await db.select().from(users).where(eq(users.normalizedEmail, current)).limit(1)
  )[0];
  if (!user || user.emailVerifiedAt)
    return Response.json(
      { error: "unavailable", message: "This address can't be changed. Sign in or contact support." },
      { status: 400 },
    );
  const clash = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.normalizedEmail, next))
    .limit(1);
  if (clash.length > 0)
    return Response.json(
      {
        error: "email_registered",
        message: "This email is already linked to a TeamBaze account. Sign in instead.",
      },
      { status: 409 },
    );
  // NOTE: dispatchEmail must stay OUTSIDE the transaction — it opens its own
  // pool connection, which deadlocks when the pool is saturated.
  const otp = generateOtp();
  const linkToken = generateToken(32);
  const expiresAt = new Date(Date.now() + AUTH_TTL.verificationMs);
  await db.transaction(async (tx) => {
    await tx.update(users).set({ email: rawNext.slice(0, 255), normalizedEmail: next }).where(eq(users.id, user.id));
    await tx
      .update(verificationTokens)
      .set({ consumedAt: new Date() })
      .where(and(eq(verificationTokens.userId, user.id), isNull(verificationTokens.consumedAt)));
    await tx.insert(verificationTokens).values([
      { userId: user.id, purpose: "email_verification_otp", tokenHash: sha256Hex(otp), expiresAt },
      { userId: user.id, purpose: "email_verification_link", tokenHash: sha256Hex(linkToken), expiresAt },
    ]);
  });
  const tpl = verifyEmailTemplate({
    name: user.displayName,
    code: otp,
    link: verifyLinkFor(linkToken),
    expiresMinutes: Math.round(AUTH_TTL.verificationMs / 60000),
  });
  await dispatchEmail({ userId: user.id, to: next, message: tpl, eventKey: "email_verification" });
  await recordAudit({
    actorUserId: user.id,
    action: "account.email_changed_pre_verify",
    resourceType: "user",
    resourceId: user.id,
  });
  return Response.json({ ok: true });
}
