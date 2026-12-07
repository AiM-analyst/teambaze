/**
 * Server-only transactional email dispatch.
 * Uses @teambaze/notifications templates + Resend REST API, records every
 * attempt in notifications/email_delivery_logs. Never throws for provider
 * failure — callers surface an honest UI state instead.
 */
import { eq } from "drizzle-orm";
import {
  devLogEmail,
  getResendConfig,
  sendEmail,
  type EmailMessage,
} from "@teambaze/notifications";
import { emailDeliveryLogs, getDb, notifications } from "@teambaze/database";

export interface DispatchResult {
  sent: boolean;
  providerId: string | null;
  error: string | null;
}

/**
 * One loud line per process when email is unconfigured. Without it, the first
 * signup silently produces no email and nobody notices until a user reports it.
 */
let warned = false;
function warnIfUnconfigured(inProduction: boolean): void {
  if (warned) return;
  warned = true;
  console.warn(
    inProduction
      ? "[email] RESEND_API_KEY / RESEND_FROM_EMAIL are not set. Transactional email is DISABLED — verification and reset emails will not be delivered."
      : "[email] RESEND_API_KEY / RESEND_FROM_EMAIL are not set. Emails will be logged to the server console instead of sent (development only).",
  );
}

function appUrl(): string {
  return (
    process.env.APP_URL ??
    process.env.NEXT_PUBLIC_APP_URL ??
    "http://localhost:3000"
  );
}

export function verifyLinkFor(token: string): string {
  return `${appUrl()}/verify-email?token=${encodeURIComponent(token)}`;
}

export function resetLinkFor(token: string): string {
  return `${appUrl()}/reset-password?token=${encodeURIComponent(token)}`;
}

export async function dispatchEmail(opts: {
  userId: string | null;
  to: string;
  message: EmailMessage;
  eventKey: string;
}): Promise<DispatchResult> {
  const db = getDb();
  const config = getResendConfig();
  const rows = await db
    .insert(notifications)
    .values({
      userId: opts.userId,
      eventKey: opts.eventKey,
      channel: "email",
      subject: opts.message.subject,
      body: opts.message.text,
      status: "queued",
    })
    .returning({ id: notifications.id });
  const notificationId = rows[0]?.id ?? null;

  const log = async (
    status: "sent" | "queued" | "failed",
    providerMessageId: string | null,
    lastError: string | null,
  ) => {
    await db.insert(emailDeliveryLogs).values({
      notificationId,
      recipientEmail: opts.to,
      providerMessageId,
      status,
      lastError,
    });
  };

  const inProduction = process.env.NODE_ENV === "production";

  if (!config) {
    // No credentials. Development logs the message so local flows stay
    // testable; production records the failure and logs one warning — it must
    // never write a live OTP into server logs.
    warnIfUnconfigured(inProduction);
    if (!inProduction) devLogEmail({ ...opts.message, to: opts.to });
    if (notificationId) {
      await db
        .update(notifications)
        .set({ status: "failed" })
        .where(eq(notifications.id, notificationId));
    }
    await log(
      "failed",
      null,
      inProduction
        ? "RESEND_API_KEY not configured — email delivery disabled"
        : "RESEND_API_KEY not configured — email logged to server console only",
    );
    return { sent: false, providerId: null, error: "email_not_configured" };
  }

  try {
    const { id } = await sendEmail(config, { ...opts.message, to: opts.to });
    await log("sent", id, null);
    return { sent: true, providerId: id, error: null };
  } catch (err) {
    const message = err instanceof Error ? err.message : "unknown_error";
    await log("failed", null, message);
    return { sent: false, providerId: null, error: "email_delivery_failed" };
  }
}
