/**
 * POST /api/clubs/:clubId/finance/stripe/sync
 *
 * Pull the club's Stripe charges into the club ledger. Idempotent: each
 * charge maps to one `payments.idempotency_key`, so running this twice
 * imports nothing the second time.
 *
 * Body (all optional): { "sinceDays": 30 } — how far back to look, 1–365.
 */
import {
  getDb,
  getPaymentProvider,
  getSealedProviderSecret,
  importStripeCharges,
  markProviderSynced,
} from "@teambaze/database";
import { openSecret, secretKeyringFromEnv } from "@teambaze/auth";
import { withClubAccess } from "../../../../../../../lib/club-route";
import { readJsonBody } from "../../../../../../../lib/club-write-http";
import { StripeError, listStripeCharges } from "../../../../../../../lib/stripe";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: { clubId: string };
}

export async function POST(req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["finance.manage"], async ({ clubId, user }) => {
    const db = getDb();
    const connection = await getPaymentProvider(db, clubId);
    if (!connection) {
      return Response.json(
        {
          error: "not_connected",
          message: "Connect a Stripe account before syncing payments.",
        },
        { status: 400 },
      );
    }

    const keyring = secretKeyringFromEnv();
    if (!keyring) {
      return Response.json(
        { error: "secrets_unavailable", message: "Server secret storage is not configured." },
        { status: 503 },
      );
    }

    const sealed = await getSealedProviderSecret(db, clubId);
    if (!sealed) {
      return Response.json(
        { error: "not_connected", message: "Connect a Stripe account before syncing payments." },
        { status: 400 },
      );
    }

    let secretKey: string;
    try {
      secretKey = openSecret(`stripe:secret:${clubId}`, sealed.secretKeySealed, keyring);
    } catch {
      return Response.json(
        {
          error: "key_unreadable",
          message: "The stored Stripe key could not be read. Reconnect the account.",
        },
        { status: 409 },
      );
    }

    const body = await readJsonBody(req);
    const raw = (body.ok ? body.value : {}) as Record<string, unknown>;
    const sinceDaysRaw = typeof raw.sinceDays === "number" ? raw.sinceDays : 30;
    const sinceDays = Math.min(Math.max(Math.round(sinceDaysRaw), 1), 365);
    const createdGte = Math.floor(Date.now() / 1000) - sinceDays * 86_400;

    let charges;
    try {
      charges = await listStripeCharges(secretKey, { createdGte });
    } catch (err) {
      const stripeErr = err instanceof StripeError ? err : null;
      const message =
        stripeErr?.status === 401
          ? "Stripe rejected the stored key. Reconnect the account."
          : stripeErr?.message ?? "Stripe could not be reached.";
      await markProviderSynced(db, { clubId, error: message });
      return Response.json(
        { error: stripeErr?.status === 401 ? "invalid_key" : "stripe_unreachable", message },
        { status: stripeErr?.status === 401 ? 400 : 502 },
      );
    }

    const result = await importStripeCharges(db, {
      clubId,
      actorUserId: user.id,
      charges,
    });
    await markProviderSynced(db, { clubId, error: null });

    return Response.json({
      ok: true,
      clubId,
      sinceDays,
      scanned: charges.length,
      ...result,
    });
  });
}
