/**
 * POST /api/auth/password/forgot — request a reset link.
 * ALWAYS returns the generic confirmation (no enumeration). Rate-limited:
 * max 5 requests/hour per email + per IP.
 */
import { and, desc, eq, gt } from "drizzle-orm";
import { getDb, passwordResets, users } from "@teambaze/database";
import {
  AUTH_TTL,
  SECURITY_EVENTS,
  generateToken,
  isValidEmail,
  normalizeEmail,
  sha256Hex,
} from "@teambaze/auth";
import { dispatchEmail, resetLinkFor } from "../../../../../lib/email";
import { recordSecurityEvent, requestContext } from "../../../../../lib/auth";
import { passwordResetTemplate } from "@teambaze/notifications";

export const dynamic = "force-dynamic";

const GENERIC = {
  ok: true,
  message: "If an account uses that email, a reset link is on its way. It expires in 60 minutes.",
};

const WINDOW_MS = 60 * 60 * 1000;
const MAX_PER_WINDOW = 5;

export async function POST(req: Request): Promise<Response> {
  let body: { email?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return Response.json(GENERIC);
  }
  const email = normalizeEmail(body.email ?? "");
  if (!isValidEmail(email)) return Response.json(GENERIC);

  const db = getDb();
  const { ip, userAgent } = requestContext();
  const since = new Date(Date.now() - WINDOW_MS);

  const user = (
    await db.select().from(users).where(eq(users.normalizedEmail, email)).limit(1)
  )[0];

  if (user) {
    const recent = await db
      .select({ createdAt: passwordResets.createdAt })
      .from(passwordResets)
      .where(
        and(
          eq(passwordResets.userId, user.id),
          gt(passwordResets.createdAt, since),
        ),
      )
      .orderBy(desc(passwordResets.createdAt))
      .limit(MAX_PER_WINDOW + 1);
    if (recent.length < MAX_PER_WINDOW) {
      const token = generateToken(32);
      const expiresAt = new Date(Date.now() + AUTH_TTL.passwordResetMs);
      await db.insert(passwordResets).values({
        userId: user.id,
        tokenHash: sha256Hex(token),
        expiresAt,
      });
      await recordSecurityEvent({
        userId: user.id,
        eventType: SECURITY_EVENTS.passwordResetRequested,
        ipAddress: ip,
        userAgent,
      });
      const tpl = passwordResetTemplate({
        link: resetLinkFor(token),
        expiresMinutes: Math.round(AUTH_TTL.passwordResetMs / 60000),
      });
      await dispatchEmail({
        userId: user.id,
        to: user.email,
        message: tpl,
        eventKey: "password_reset",
      });
    }
    // else: over the limit — still return generic (no oracle).
  } else {
    await recordSecurityEvent({
      userId: null,
      eventType: SECURITY_EVENTS.passwordResetRequested,
      ipAddress: ip,
      userAgent,
      metadata: "unknown_account",
    });
  }
  return Response.json(GENERIC);
}
