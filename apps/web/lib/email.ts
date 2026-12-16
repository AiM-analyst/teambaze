/**
 * Server-only transactional email dispatch.
 * Uses @teambaze/notifications templates and Resend or Cloudflare Email Service, records every
 * attempt in notifications/email_delivery_logs. Never throws for provider
 * failure — callers surface an honest UI state instead.
 */
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { eq } from "drizzle-orm";
import {
  devLogEmail,
  type EmailMessage,
} from "@teambaze/notifications";
import { emailDeliveryLogs, getDb, notifications } from "@teambaze/database";

export interface DispatchResult {
  sent: boolean;
  providerId: string | null;
  error: string | null;
}

interface EmailBinding {
  send(message: EmailMessage & { from: { email: string; name: string } }): Promise<{ messageId: string }>;
}

interface ResendConfig { apiKey: string; from: string }

export function getResendEmail(): ResendConfig | null {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = (process.env.RESEND_FROM_EMAIL ?? process.env.CLOUDFLARE_EMAIL_FROM)?.trim();
  return apiKey && from ? { apiKey, from } : null;
}

export function getCloudflareEmail() {
  const from = process.env.CLOUDFLARE_EMAIL_FROM?.trim();
  if (!from) return null;
  try {
    const email = (getCloudflareContext().env as { TRANSACTIONAL_EMAIL?: EmailBinding }).TRANSACTIONAL_EMAIL;
    return email ? { email, from } : null;
  } catch {
    return null;
  }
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
  const resend = getResendEmail();
  const cloudflare = getCloudflareEmail();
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

  if (!resend && !cloudflare) {
    // No credentials. Development logs the message so local flows stay
    // testable; production records the failure and logs one warning — it must
    // never write a live OTP into server logs.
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
        ? "Resend or Cloudflare Email Service not configured — email delivery disabled"
        : "Resend or Cloudflare Email Service not configured — email logged to server console only",
    );
    return { sent: false, providerId: null, error: "email_not_configured" };
  }

  let providerId: string;
  try {
    if (resend) {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${resend.apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: `TeamBaze <${resend.from}>`,
          to: [opts.to],
          subject: opts.message.subject,
          html: opts.message.html,
          text: opts.message.text,
        }),
      });
      const payload = await response.json().catch(() => ({})) as { id?: string; message?: string };
      if (!response.ok || !payload.id) throw new Error(payload.message ?? "resend_delivery_failed");
      providerId = payload.id;
    } else {
      const result = await cloudflare!.email.send({
        ...opts.message,
        to: opts.to,
        from: { email: cloudflare!.from, name: "TeamBaze" },
      });
      providerId = result.messageId;
    }
  } catch (error) {
    const code = error instanceof Error && "code" in error && typeof error.code === "string"
      ? error.code
      : "email_delivery_failed";
    if (notificationId) {
      await db.update(notifications).set({ status: "failed" }).where(eq(notifications.id, notificationId));
    }
    await log("failed", null, code);
    return { sent: false, providerId: null, error: "email_delivery_failed" };
  }
  if (notificationId) {
    await db.update(notifications).set({ status: "sent" }).where(eq(notifications.id, notificationId));
  }
  await log("sent", providerId, null);
  return { sent: true, providerId, error: null };
}
