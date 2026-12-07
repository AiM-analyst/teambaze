/**
 * POST /api/webhooks/stripe/:clubId
 *
 * Stripe calls this when money moves, so a payment taken on any page lands
 * in the club ledger without anyone opening the Stripe dashboard.
 *
 * Security:
 * - no session: the signature IS the authentication
 * - the raw body is verified against the club's own signing secret
 * - an unverified or stale request is rejected before any write
 * - the club id in the path only selects which secret to verify with; a
 *   valid signature for club A can never write to club B
 */
import {
  getDb,
  getSealedProviderSecret,
  importStripeCharges,
  markProviderSynced,
  type ImportableCharge,
} from "@teambaze/database";
import { openSecret, secretKeyringFromEnv } from "@teambaze/auth";
import { verifyStripeSignature } from "../../../../../lib/stripe";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: { clubId: string };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface StripeEvent {
  id?: string;
  type?: string;
  data?: { object?: Record<string, unknown> };
}

function toCharge(object: Record<string, unknown>): ImportableCharge | null {
  const id = typeof object.id === "string" ? object.id : null;
  const amount = typeof object.amount === "number" ? object.amount : null;
  if (!id || amount === null) return null;
  const billing = object.billing_details as { email?: string | null } | undefined;
  return {
    id,
    amount,
    currency: typeof object.currency === "string" ? object.currency.toUpperCase() : "GBP",
    status: typeof object.status === "string" ? object.status : "succeeded",
    paid: object.paid !== false,
    refunded: object.refunded === true,
    amountRefunded: typeof object.amount_refunded === "number" ? object.amount_refunded : 0,
    created: typeof object.created === "number" ? object.created : Math.floor(Date.now() / 1000),
    description: typeof object.description === "string" ? object.description : null,
    receiptEmail: typeof object.receipt_email === "string" ? object.receipt_email : null,
    billingEmail: billing?.email ?? null,
    customerId: typeof object.customer === "string" ? object.customer : null,
    paymentIntentId: typeof object.payment_intent === "string" ? object.payment_intent : null,
    metadata: (object.metadata as Record<string, string>) ?? {},
    sourceType: null,
  };
}

export async function POST(req: Request, { params }: RouteParams): Promise<Response> {
  const clubId = params.clubId?.trim() ?? "";
  if (!UUID_RE.test(clubId)) {
    return Response.json({ error: "not_found" }, { status: 404 });
  }

  const keyring = secretKeyringFromEnv();
  if (!keyring) {
    return Response.json({ error: "secrets_unavailable" }, { status: 503 });
  }

  const db = getDb();
  const sealed = await getSealedProviderSecret(db, clubId);
  if (!sealed?.webhookSecretSealed) {
    // No endpoint configured for this club: 404 rather than 401 so an
    // unauthenticated caller learns nothing about which clubs exist.
    return Response.json({ error: "not_found" }, { status: 404 });
  }

  let signingSecret: string;
  try {
    signingSecret = openSecret(`stripe:webhook:${clubId}`, sealed.webhookSecretSealed, keyring);
  } catch {
    return Response.json({ error: "not_found" }, { status: 404 });
  }

  const rawBody = await req.text();
  const verification = verifyStripeSignature(
    rawBody,
    req.headers.get("stripe-signature"),
    signingSecret,
  );
  if (!verification.ok) {
    return Response.json(
      { error: "invalid_signature", reason: verification.reason },
      { status: 400 },
    );
  }

  let event: StripeEvent;
  try {
    event = JSON.parse(rawBody) as StripeEvent;
  } catch {
    return Response.json({ error: "invalid_payload" }, { status: 400 });
  }

  const type = event.type ?? "";
  const object = event.data?.object ?? {};

  // Only money-moving events are handled; everything else is acknowledged
  // so Stripe stops retrying it.
  if (type === "charge.succeeded" || type === "charge.refunded" || type === "charge.updated") {
    const charge = toCharge(object);
    if (!charge) return Response.json({ ok: true, ignored: "unmappable_charge" });
    const result = await importStripeCharges(db, {
      clubId,
      // Webhook writes are attributed to the connection, not a person.
      actorUserId: null,
      charges: [charge],
    });
    await markProviderSynced(db, { clubId, error: null });
    return Response.json({ ok: true, received: true, ...result });
  }

  return Response.json({ ok: true, received: true, ignored: type || "unknown" });
}
