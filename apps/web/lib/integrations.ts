import { getCloudflareEmail, getResendEmail } from "./email";

/**
 * Third-party integration status.
 *
 * Nothing here pretends to work. An integration reports `configured: false`
 * until real credentials exist, and the UI shows that plainly rather than a
 * button that silently does nothing. PlayCricket has no public write API, so
 * even when configured it is a read-only import of fixtures/results.
 */

export interface IntegrationStatus {
  key: string;
  name: string;
  configured: boolean;
  /** What the integration does once configured. */
  capability: string;
  /** What is missing right now, in the user's terms. */
  missing: string[];
  /** Honest note about limits that credentials do not remove. */
  note: string;
}

function has(...keys: string[]): boolean {
  return keys.every((key) => {
    const value = process.env[key];
    return typeof value === "string" && value.trim().length > 0;
  });
}

export function playCricketStatus(): IntegrationStatus {
  const configured = has("PLAYCRICKET_API_KEY", "PLAYCRICKET_CLUB_ID");
  const missing: string[] = [];
  if (!has("PLAYCRICKET_API_KEY")) missing.push("PLAYCRICKET_API_KEY");
  if (!has("PLAYCRICKET_CLUB_ID")) missing.push("PLAYCRICKET_CLUB_ID");
  return {
    key: "playcricket",
    name: "PlayCricket",
    configured,
    capability: "Import fixtures and results from your PlayCricket club page.",
    missing,
    note: "PlayCricket is read-only: fixtures imported here are copies. Edits made in TeamBaze are not pushed back.",
  };
}

export function stripeStatus(): IntegrationStatus {
  const configured = has("STRIPE_SECRET_KEY");
  return {
    key: "stripe",
    name: "Stripe",
    configured,
    capability: "Take card payments online against club invoices.",
    missing: configured ? [] : ["STRIPE_SECRET_KEY"],
    note: "Manual payments (bank transfer, cash) work without Stripe and are recorded the same way.",
  };
}

export function cloudflareEmailStatus(): IntegrationStatus {
  const resend = getResendEmail();
  const cloudflare = getCloudflareEmail();
  const configured = Boolean(resend || cloudflare);
  return {
    key: "email",
    name: "Cloudflare Email Service",
    configured,
    capability: "Send verification, invitation and reset emails.",
    missing: configured ? [] : ["RESEND_API_KEY + RESEND_FROM_EMAIL or TRANSACTIONAL_EMAIL + CLOUDFLARE_EMAIL_FROM"],
    note: resend ? "Resend API and sender are configured." : cloudflare ? "The Cloudflare email binding and sender are configured." : "Connect a verified sending domain and configure a transactional email provider.",
  };
}

export function allIntegrationStatuses(): IntegrationStatus[] {
  return [cloudflareEmailStatus(), stripeStatus(), playCricketStatus()];
}
