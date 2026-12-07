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

export function resendStatus(): IntegrationStatus {
  const configured = has("RESEND_API_KEY", "RESEND_FROM_EMAIL");
  const missing: string[] = [];
  if (!has("RESEND_API_KEY")) missing.push("RESEND_API_KEY");
  if (!has("RESEND_FROM_EMAIL")) missing.push("RESEND_FROM_EMAIL");
  return {
    key: "resend",
    name: "Email delivery (Resend)",
    configured,
    capability: "Send verification, invitation and reset emails.",
    missing,
    note: configured
      ? "Emails are delivered by Resend."
      : "Without credentials, development logs emails to the server console and production records a failed delivery. Invitation links can always be copied manually.",
  };
}

export function allIntegrationStatuses(): IntegrationStatus[] {
  return [resendStatus(), stripeStatus(), playCricketStatus()];
}
