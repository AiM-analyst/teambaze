import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Minimal Stripe REST client.
 *
 * Deliberately dependency-free: the four calls this app needs (account,
 * charges, payment intents, webhook signature) are plain form-encoded
 * requests. Keeping the surface this small means a club's key is only ever
 * used in one place, and every call is easy to audit.
 *
 * The secret key is passed in per call — it is never read from a module
 * global, so a request for club A can never accidentally use club B's key.
 */

const STRIPE_API = "https://api.stripe.com/v1";
const TIMEOUT_MS = 15_000;

export class StripeError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = "StripeError";
    this.status = status;
    this.code = code;
  }
}

function encodeForm(params: Record<string, string | number | boolean | undefined>): string {
  const body = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined) continue;
    body.append(key, String(value));
  }
  return body.toString();
}

async function stripeRequest<T>(
  secretKey: string,
  path: string,
  init: { method?: "GET" | "POST"; params?: Record<string, string | number | boolean | undefined> } = {},
): Promise<T> {
  const method = init.method ?? "GET";
  const query = method === "GET" && init.params ? `?${encodeForm(init.params)}` : "";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(`${STRIPE_API}${path}${query}`, {
      method,
      headers: {
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": "application/x-www-form-urlencoded",
        "Stripe-Version": "2024-06-20",
      },
      body: method === "POST" && init.params ? encodeForm(init.params) : undefined,
      signal: controller.signal,
      cache: "no-store",
    });
  } catch (err) {
    clearTimeout(timer);
    const aborted = err instanceof Error && err.name === "AbortError";
    throw new StripeError(
      aborted ? "Stripe did not respond in time." : "Could not reach Stripe.",
      0,
      aborted ? "timeout" : "network_error",
    );
  }
  clearTimeout(timer);

  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  if (!res.ok) {
    const error = (json as { error?: { message?: string; code?: string; type?: string } } | null)?.error;
    throw new StripeError(
      error?.message ?? `Stripe returned ${res.status}.`,
      res.status,
      error?.code ?? error?.type ?? "stripe_error",
    );
  }
  return json as T;
}

export interface StripeAccount {
  id: string;
  name: string | null;
  livemode: boolean;
  country: string | null;
  defaultCurrency: string | null;
  chargesEnabled: boolean;
}

export async function retrieveStripeAccount(secretKey: string): Promise<StripeAccount> {
  const account = await stripeRequest<{
    id: string;
    business_profile?: { name?: string | null } | null;
    settings?: { dashboard?: { display_name?: string | null } | null } | null;
    country?: string | null;
    default_currency?: string | null;
    charges_enabled?: boolean;
  }>(secretKey, "/account");
  return {
    id: account.id,
    name:
      account.settings?.dashboard?.display_name ??
      account.business_profile?.name ??
      null,
    livemode: account.id.startsWith("acct_") ? !secretKey.startsWith("sk_test_") : false,
    country: account.country ?? null,
    defaultCurrency: account.default_currency ?? null,
    chargesEnabled: account.charges_enabled !== false,
  };
}

export interface StripeCharge {
  id: string;
  amount: number;
  currency: string;
  status: string;
  paid: boolean;
  refunded: boolean;
  amountRefunded: number;
  created: number;
  description: string | null;
  receiptEmail: string | null;
  billingEmail: string | null;
  customerId: string | null;
  paymentIntentId: string | null;
  metadata: Record<string, string>;
  /** Where the money came from, e.g. "card", "bank_transfer". */
  sourceType: string | null;
}

interface RawCharge {
  id: string;
  amount: number;
  currency: string;
  status: string;
  paid: boolean;
  refunded: boolean;
  amount_refunded: number;
  created: number;
  description?: string | null;
  receipt_email?: string | null;
  billing_details?: { email?: string | null } | null;
  customer?: string | null;
  payment_intent?: string | null;
  metadata?: Record<string, string> | null;
  payment_method_details?: { type?: string | null } | null;
}

function mapCharge(raw: RawCharge): StripeCharge {
  return {
    id: raw.id,
    amount: raw.amount,
    currency: (raw.currency ?? "gbp").toUpperCase(),
    status: raw.status,
    paid: raw.paid,
    refunded: raw.refunded,
    amountRefunded: raw.amount_refunded ?? 0,
    created: raw.created,
    description: raw.description ?? null,
    receiptEmail: raw.receipt_email ?? null,
    billingEmail: raw.billing_details?.email ?? null,
    customerId: raw.customer ?? null,
    paymentIntentId: raw.payment_intent ?? null,
    metadata: raw.metadata ?? {},
    sourceType: raw.payment_method_details?.type ?? null,
  };
}

/**
 * Charges created at or after `createdGte` (unix seconds), newest first.
 * Paginates with `starting_after` until the page is short or the cap is hit.
 */
export async function listStripeCharges(
  secretKey: string,
  opts: { createdGte?: number; maxPages?: number } = {},
): Promise<StripeCharge[]> {
  const maxPages = Math.min(Math.max(opts.maxPages ?? 5, 1), 20);
  const out: StripeCharge[] = [];
  let startingAfter: string | undefined;
  for (let page = 0; page < maxPages; page += 1) {
    const res = await stripeRequest<{ data: RawCharge[]; has_more: boolean }>(secretKey, "/charges", {
      params: {
        limit: 100,
        "created[gte]": opts.createdGte,
        starting_after: startingAfter,
      },
    });
    for (const raw of res.data ?? []) out.push(mapCharge(raw));
    if (!res.has_more || !res.data?.length) break;
    startingAfter = res.data[res.data.length - 1]?.id;
    if (!startingAfter) break;
  }
  return out;
}

export interface StripePaymentIntent {
  id: string;
  amount: number;
  currency: string;
  status: string;
  created: number;
  description: string | null;
  receiptEmail: string | null;
  metadata: Record<string, string>;
}

export async function listStripePaymentIntents(
  secretKey: string,
  opts: { createdGte?: number; maxPages?: number } = {},
): Promise<StripePaymentIntent[]> {
  const maxPages = Math.min(Math.max(opts.maxPages ?? 3, 1), 10);
  const out: StripePaymentIntent[] = [];
  let startingAfter: string | undefined;
  for (let page = 0; page < maxPages; page += 1) {
    const res = await stripeRequest<{
      data: Array<{
        id: string;
        amount: number;
        currency: string;
        status: string;
        created: number;
        description?: string | null;
        receipt_email?: string | null;
        metadata?: Record<string, string> | null;
      }>;
      has_more: boolean;
    }>(secretKey, "/payment_intents", {
      params: { limit: 100, starting_after: startingAfter },
    });
    for (const raw of res.data ?? []) {
      out.push({
        id: raw.id,
        amount: raw.amount,
        currency: (raw.currency ?? "gbp").toUpperCase(),
        status: raw.status,
        created: raw.created,
        description: raw.description ?? null,
        receiptEmail: raw.receipt_email ?? null,
        metadata: raw.metadata ?? {},
      });
    }
    if (!res.has_more || !res.data?.length) break;
    startingAfter = res.data[res.data.length - 1]?.id;
    if (!startingAfter) break;
  }
  return out;
}

/**
 * Verify a `Stripe-Signature` header against the raw request body.
 *
 * Header shape: `t=<unix>,v1=<hex>[,v1=<hex>…]`. The signed payload is
 * `${t}.${rawBody}` HMAC-SHA256'd with the endpoint's signing secret.
 * A timestamp older than `toleranceSeconds` is rejected (replay window).
 */
export function verifyStripeSignature(
  rawBody: string,
  signatureHeader: string | null,
  signingSecret: string,
  toleranceSeconds = 300,
  nowSeconds = Math.floor(Date.now() / 1000),
): { ok: true } | { ok: false; reason: "missing_header" | "malformed" | "timestamp_out_of_tolerance" | "no_match" } {
  if (!signatureHeader) return { ok: false, reason: "missing_header" };
  const parts = signatureHeader.split(",").map((p) => p.trim());
  let timestamp: number | null = null;
  const signatures: string[] = [];
  for (const part of parts) {
    const [key, value] = part.split("=");
    if (key === "t" && value) timestamp = Number.parseInt(value, 10);
    if (key === "v1" && value) signatures.push(value);
  }
  if (timestamp === null || !Number.isFinite(timestamp) || signatures.length === 0) {
    return { ok: false, reason: "malformed" };
  }
  if (Math.abs(nowSeconds - timestamp) > toleranceSeconds) {
    return { ok: false, reason: "timestamp_out_of_tolerance" };
  }
  const expected = createHmac("sha256", signingSecret)
    .update(`${timestamp}.${rawBody}`, "utf8")
    .digest("hex");
  const expectedBuf = Buffer.from(expected, "utf8");
  for (const candidate of signatures) {
    const candidateBuf = Buffer.from(candidate, "utf8");
    if (candidateBuf.length === expectedBuf.length && timingSafeEqual(candidateBuf, expectedBuf)) {
      return { ok: true };
    }
  }
  return { ok: false, reason: "no_match" };
}

/** Stripe keys are recognisable; reject obvious typos before a network call. */
export function looksLikeStripeSecretKey(value: string): boolean {
  return /^(sk|rk)_(test|live)_[A-Za-z0-9]{10,}$/.test(value.trim());
}

export function looksLikeStripePublishableKey(value: string): boolean {
  return /^pk_(test|live)_[A-Za-z0-9]{10,}$/.test(value.trim());
}

export function looksLikeStripeWebhookSecret(value: string): boolean {
  return /^whsec_[A-Za-z0-9]{10,}$/.test(value.trim());
}
