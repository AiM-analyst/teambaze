import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  looksLikeStripePublishableKey,
  looksLikeStripeSecretKey,
  looksLikeStripeWebhookSecret,
  verifyStripeSignature,
} from "./stripe";

/**
 * Webhook signature verification is the only authentication on the Stripe
 * webhook, so it is tested against the exact header shape Stripe sends.
 */
function sign(payload: string, secret: string, timestamp: number): string {
  const signature = createHmac("sha256", secret).update(`${timestamp}.${payload}`).digest("hex");
  return `t=${timestamp},v1=${signature}`;
}

describe("verifyStripeSignature", () => {
  const secret = "whsec_test_abcdefghijklmnop";
  const body = JSON.stringify({ id: "evt_1", type: "charge.succeeded" });
  const now = 1_800_000_000;

  it("accepts a correctly signed payload", () => {
    expect(verifyStripeSignature(body, sign(body, secret, now), secret, 300, now)).toEqual({
      ok: true,
    });
  });

  it("accepts when any one of several v1 signatures matches", () => {
    const good = sign(body, secret, now).split("v1=")[1];
    const header = `t=${now},v1=${"0".repeat(64)},v1=${good}`;
    expect(verifyStripeSignature(body, header, secret, 300, now).ok).toBe(true);
  });

  it("rejects a tampered body", () => {
    const header = sign(body, secret, now);
    const result = verifyStripeSignature(`${body} `, header, secret, 300, now);
    expect(result).toEqual({ ok: false, reason: "no_match" });
  });

  it("rejects the wrong secret", () => {
    const header = sign(body, "whsec_other", now);
    expect(verifyStripeSignature(body, header, secret, 300, now)).toEqual({
      ok: false,
      reason: "no_match",
    });
  });

  it("rejects a stale timestamp (replay window)", () => {
    const header = sign(body, secret, now - 3_600);
    expect(verifyStripeSignature(body, header, secret, 300, now)).toEqual({
      ok: false,
      reason: "timestamp_out_of_tolerance",
    });
  });

  it("rejects a missing or malformed header", () => {
    expect(verifyStripeSignature(body, null, secret, 300, now)).toEqual({
      ok: false,
      reason: "missing_header",
    });
    expect(verifyStripeSignature(body, "garbage", secret, 300, now)).toEqual({
      ok: false,
      reason: "malformed",
    });
    expect(verifyStripeSignature(body, `t=${now}`, secret, 300, now)).toEqual({
      ok: false,
      reason: "malformed",
    });
  });
});

describe("Stripe key shape checks", () => {
  it("accepts real-looking keys", () => {
    expect(looksLikeStripeSecretKey("sk_test_51Habcdefghij")).toBe(true);
    expect(looksLikeStripeSecretKey("sk_live_51Habcdefghij")).toBe(true);
    expect(looksLikeStripePublishableKey("pk_test_51Habcdefghij")).toBe(true);
    expect(looksLikeStripeWebhookSecret("whsec_abcdefghijklmnop")).toBe(true);
  });

  it("rejects obvious typos before any network call", () => {
    expect(looksLikeStripeSecretKey("sk_51Habcdefghij")).toBe(false);
    expect(looksLikeStripeSecretKey("pk_test_51Habcdefghij")).toBe(false);
    expect(looksLikeStripeSecretKey("")).toBe(false);
    expect(looksLikeStripePublishableKey("sk_test_51Habcdefghij")).toBe(false);
    expect(looksLikeStripeWebhookSecret("sk_test_51Habcdefghij")).toBe(false);
  });
});
