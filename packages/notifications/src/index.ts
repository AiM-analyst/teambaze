/**
 * @teambaze/notifications — transactional email via Resend (server-only).
 *
 * Zero dependencies: direct `fetch` to the Resend REST API, no SDK.
 * RESEND_API_KEY never leaves the server; templates never embed secrets.
 * When credentials are absent (local dev / tests), callers use
 * `devLogEmail` so nothing is silently dropped.
 */

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface ResendConfig {
  apiKey: string;
  from: string;
}

export class ResendError extends Error {
  readonly providerMessage: string;
  /** HTTP status from Resend, or null for a network-level failure. */
  readonly status: number | null;
  /** True for failures worth one immediate retry (network, 429, 5xx). */
  readonly retryable: boolean;

  constructor(providerMessage: string, status: number | null = null) {
    super(`Resend delivery failed: ${providerMessage}`);
    this.name = "ResendError";
    this.providerMessage = providerMessage;
    this.status = status;
    this.retryable =
      status === null || status === 429 || (status >= 500 && status <= 599);
  }
}

/**
 * Send one transactional email. Throws ResendError on provider failure —
 * callers record that in email_delivery_logs and show an honest UI state.
 */
export async function sendEmail(
  config: ResendConfig,
  message: EmailMessage,
): Promise<{ id: string }> {
  const attempt = async (): Promise<{ id: string }> => {
    let res: Response;
    try {
      res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${config.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: config.from,
          to: [message.to],
          subject: message.subject,
          html: message.html,
          text: message.text,
        }),
      });
    } catch (err) {
      // Network-level failure: no status, retryable by definition.
      const reason = err instanceof Error ? err.message : "network_error";
      throw new ResendError(reason, null);
    }
    let body: unknown = null;
    try {
      body = await res.json();
    } catch {
      body = null;
    }
    if (!res.ok) {
      const msg =
        typeof body === "object" && body !== null && "message" in body
          ? String((body as { message: unknown }).message)
          : `HTTP ${res.status}`;
      throw new ResendError(msg, res.status);
    }
    const id =
      typeof body === "object" && body !== null && "id" in body
        ? String((body as { id: unknown }).id)
        : "";
    return { id };
  };

  try {
    return await attempt();
  } catch (err) {
    // One immediate retry, only for transient failures (network / 429 / 5xx).
    // Auth and validation failures are never retried — a bad key stays bad.
    if (err instanceof ResendError && err.retryable) {
      return await attempt();
    }
    throw err;
  }
}

/**
 * Dev/test fallback: records the would-be email without sending it.
 *
 * Never prints the recipient or body in production — a live OTP must not
 * reach server logs. In development it prints only the metadata line.
 */
export function devLogEmail(message: EmailMessage): { id: string } {
  const id = `dev-${Date.now().toString(36)}`;
  if (process.env.NODE_ENV !== "production") {
    console.log(
      `[notifications:dev] to=${message.to} subject=${message.subject} id=${id}`,
    );
  }
  return { id };
}

export function getResendConfig(): ResendConfig | null {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  if (!apiKey || !from) return null;
  return { apiKey, from };
}

/* ------------------------------------------------------------------ */
/* Branded templates — TeamBaze tokens, responsive, plaintext twin.    */
/* ------------------------------------------------------------------ */

const BRAND = {
  midnight: "#0B1220",
  mint: "#29D9B2",
  periwinkle: "#8295FF",
  ivory: "#F6F8FC",
  slate: "#64748B",
} as const;

function shell(title: string, preheader: string, bodyHtml: string): string {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>${title}</title></head><body style="margin:0;padding:0;background-color:${BRAND.ivory};font-family:Inter,Helvetica,Arial,sans-serif;color:${BRAND.midnight};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${preheader}</div>
<div style="max-width:560px;margin:0 auto;padding:32px 24px;">
<div style="background-color:${BRAND.midnight};border-radius:16px 16px 0 0;padding:24px 32px;">
<p style="margin:0;color:#ffffff;font-size:20px;font-weight:700;letter-spacing:0.01em;">TeamBaze</p>
<p style="margin:4px 0 0;color:${BRAND.mint};font-size:12px;letter-spacing:0.08em;text-transform:uppercase;">Everything Behind the Game</p>
</div>
<div style="background-color:#ffffff;border-radius:0 0 16px 16px;padding:32px;">${bodyHtml}</div>
<p style="font-size:12px;color:${BRAND.slate};text-align:center;margin:24px 0 0;">TeamBaze Technologies · This is an automated message, please do not reply.<br/>If you did not request this, contact your club administrator or support.</p>
</div></body></html>`;
}

function cta(href: string, label: string): string {
  return `<p style="margin:24px 0;"><a href="${href}" style="display:inline-block;background-color:${BRAND.mint};color:${BRAND.midnight};font-weight:700;font-size:15px;text-decoration:none;padding:14px 28px;border-radius:999px;">${label}</a></p>`;
}

export interface VerifyEmailParams {
  name: string | null;
  code: string;
  link: string;
  expiresMinutes: number;
}

export function verifyEmailTemplate(p: VerifyEmailParams): EmailMessage {
  const greeting = p.name ? `Hi ${p.name},` : "Hi,";
  const html = shell(
    "Verify your email address",
    `Your TeamBaze verification code (expires in ${p.expiresMinutes} minutes).`,
    `<h1 style="margin:0 0 8px;font-size:22px;">Verify your email address</h1>
<p>${greeting} enter this 6-digit code to finish creating your TeamBaze account. It expires in ${p.expiresMinutes} minutes and can only be used once.</p>
<p style="font-size:32px;font-weight:700;letter-spacing:0.35em;margin:24px 0;">${p.code}</p>
<p>Or confirm instantly:</p>${cta(p.link, "Verify email address")}
<p style="font-size:13px;color:${BRAND.slate};">Didn't create a TeamBaze account? You can safely ignore this email.</p>`,
  );
  return {
    to: "",
    subject: "Verify your TeamBaze email address",
    html,
    text: `${greeting}\n\nYour TeamBaze verification code is: ${p.code}\nIt expires in ${p.expiresMinutes} minutes and is single-use.\n\nOr verify here: ${p.link}\n\nIf you didn't create an account, ignore this email.`,
  };
}

export function welcomeEmailTemplate(name: string | null): EmailMessage {
  const greeting = name ? `Hi ${name},` : "Hi,";
  const html = shell(
    "Welcome to TeamBaze",
    "Your account is verified — here's what to do next.",
    `<h1 style="margin:0 0 8px;font-size:22px;">Welcome to TeamBaze</h1>
<p>${greeting} your email is verified. One account covers every club you join — players, parents, fans and staff all sign in the same way, and club roles come from invitations or approvals, never from signup.</p>
<p style="font-size:13px;color:${BRAND.slate};">Next: choose your club to request membership, or create a club workspace if you run one.</p>`,
  );
  return {
    to: "",
    subject: "Welcome to TeamBaze — email verified",
    html,
    text: `${greeting}\n\nWelcome to TeamBaze — your email is verified.\nOne account covers every club you join; club roles come from invitations or approvals.\n\nNext: choose your club to request membership, or create a club workspace if you run one.`,
  };
}

export interface PasswordResetParams {
  link: string;
  expiresMinutes: number;
}

export function passwordResetTemplate(p: PasswordResetParams): EmailMessage {
  const html = shell(
    "Reset your TeamBaze password",
    `Password reset link (expires in ${p.expiresMinutes} minutes, single-use).`,
    `<h1 style="margin:0 0 8px;font-size:22px;">Reset your password</h1>
<p>We received a password-reset request. This single-use link expires in ${p.expiresMinutes} minutes.</p>${cta(p.link, "Set a new password")}
<p style="font-size:13px;color:${BRAND.slate};">Didn't ask for this? Your password is unchanged — contact your club administrator if you're concerned.</p>`,
  );
  return {
    to: "",
    subject: "Reset your TeamBaze password",
    html,
    text: `We received a password-reset request.\n\nSet a new password here (single-use, expires in ${p.expiresMinutes} minutes): ${p.link}\n\nDidn't ask for this? Your password is unchanged.`,
  };
}

export function passwordChangedTemplate(when: string): EmailMessage {
  const html = shell(
    "Your password was changed",
    "Security notice: your TeamBaze password was just changed.",
    `<h1 style="margin:0 0 8px;font-size:22px;">Your password was changed</h1>
<p>Your TeamBaze password was changed on ${when}. All other sessions were signed out as a precaution.</p>
<p style="font-size:13px;color:${BRAND.slate};">Wasn't you? Reset your password immediately and contact support.</p>`,
  );
  return {
    to: "",
    subject: "Security notice: TeamBaze password changed",
    html,
    text: `Your TeamBaze password was changed on ${when}. All other sessions were signed out.\n\nWasn't you? Reset your password immediately and contact support.`,
  };
}

export interface SecurityAlertParams {
  event: string;
  when: string;
  ip: string | null;
}

export function securityAlertTemplate(p: SecurityAlertParams): EmailMessage {
  const html = shell(
    "TeamBaze security alert",
    `Security notice: ${p.event}.`,
    `<h1 style="margin:0 0 8px;font-size:22px;">Security alert</h1>
<p><strong>${p.event}</strong></p>
<p style="font-size:13px;color:${BRAND.slate};">When: ${p.when}${p.ip ? `<br/>IP: ${p.ip}` : ""}</p>
<p style="font-size:13px;color:${BRAND.slate};">Wasn't you? Reset your password and contact your club administrator.</p>`,
  );
  return {
    to: "",
    subject: `TeamBaze security alert: ${p.event}`,
    html,
    text: `Security alert: ${p.event}\nWhen: ${p.when}${p.ip ? `\nIP: ${p.ip}` : ""}\n\nWasn't you? Reset your password and contact your club administrator.`,
  };
}

export interface InvitationAcceptedParams {
  clubName: string;
  role: string;
}

export function invitationAcceptedTemplate(
  p: InvitationAcceptedParams,
): EmailMessage {
  const html = shell(
    "Club invitation accepted",
    `You joined ${p.clubName}.`,
    `<h1 style="margin:0 0 8px;font-size:22px;">You're in</h1>
<p>Your invitation to <strong>${p.clubName}</strong> was accepted with the role <strong>${p.role}</strong>. Sign in to open your workspace.</p>`,
  );
  return {
    to: "",
    subject: `You joined ${p.clubName} on TeamBaze`,
    html,
    text: `Your invitation to ${p.clubName} was accepted (role: ${p.role}). Sign in to open your workspace.`,
  };
}

export interface ClubInvitationParams {
  clubName: string;
  role: string;
  inviteUrl: string;
  inviterName: string | null;
}

/**
 * Staff invitation email. The link is the only actionable content — it is
 * also shown in the admin UI so the invitation still works when email
 * delivery is not configured.
 */
export function clubInvitationTemplate(p: ClubInvitationParams): EmailMessage {
  const from = p.inviterName ? `${p.inviterName} invited you` : "You have been invited";
  const html = shell(
    `Invitation to ${p.clubName}`,
    `${from} to join ${p.clubName} on TeamBaze.`,
    `<h1 style="margin:0 0 8px;font-size:22px;">Join ${p.clubName}</h1>
<p>${from} to join <strong>${p.clubName}</strong> on TeamBaze as <strong>${p.role}</strong>.</p>
<p style="margin:24px 0;"><a href="${p.inviteUrl}" style="background:#0B1220;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;display:inline-block;">Accept invitation</a></p>
<p style="color:#64748B;font-size:13px;">Or paste this link into your browser:<br>${p.inviteUrl}</p>
<p style="color:#64748B;font-size:13px;">Your membership stays pending until a club administrator approves it. This link expires in 14 days.</p>`,
  );
  return {
    to: "",
    subject: `${from} to ${p.clubName} on TeamBaze`,
    html,
    text: `${from} to join ${p.clubName} on TeamBaze as ${p.role}.\n\nAccept: ${p.inviteUrl}\n\nYour membership stays pending until a club administrator approves it. This link expires in 14 days.`,
  };
}
