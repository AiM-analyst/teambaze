/**
 * GET    /api/clubs/:clubId/finance/stripe — connection status (never the key)
 * PUT    /api/clubs/:clubId/finance/stripe — connect or replace the club's key
 * DELETE /api/clubs/:clubId/finance/stripe — disconnect
 *
 * The secret key is verified against Stripe before it is stored, then sealed
 * with AES-256-GCM. It is never returned to a client, never logged, and never
 * written in plaintext — if no sealing key is configured the write is refused
 * with 503 rather than falling back to storing the raw value.
 */
import {
  disconnectPaymentProvider,
  getDb,
  getPaymentProvider,
  savePaymentProvider,
} from "@teambaze/database";
import { maskSecret, sealSecret, secretKeyringFromEnv } from "@teambaze/auth";
import { withClubAccess } from "../../../../../../lib/club-route";
import { invalidFields, readJsonBody } from "../../../../../../lib/club-write-http";
import {
  StripeError,
  looksLikeStripePublishableKey,
  looksLikeStripeSecretKey,
  looksLikeStripeWebhookSecret,
  retrieveStripeAccount,
} from "../../../../../../lib/stripe";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: { clubId: string };
}

export async function GET(_req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["finance.view"], async ({ clubId }) => {
    const connection = await getPaymentProvider(getDb(), clubId);
    return Response.json({ ok: true, clubId, connection });
  });
}

export async function PUT(req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["finance.manage"], async ({ clubId, user }) => {
    const body = await readJsonBody(req);
    if (!body.ok) return body.response;
    const raw = (body.value ?? {}) as Record<string, unknown>;

    const secretKey = typeof raw.secretKey === "string" ? raw.secretKey.trim() : "";
    const publishableKey =
      typeof raw.publishableKey === "string" ? raw.publishableKey.trim() : "";
    const webhookSecret =
      typeof raw.webhookSecret === "string" ? raw.webhookSecret.trim() : "";

    const errors: Array<{ field: string; message: string }> = [];
    if (!secretKey) {
      errors.push({ field: "secretKey", message: "Paste your Stripe secret key." });
    } else if (!looksLikeStripeSecretKey(secretKey)) {
      errors.push({
        field: "secretKey",
        message: "That does not look like a Stripe secret key (sk_live_… or sk_test_…).",
      });
    }
    if (publishableKey && !looksLikeStripePublishableKey(publishableKey)) {
      errors.push({
        field: "publishableKey",
        message: "That does not look like a Stripe publishable key (pk_live_… or pk_test_…).",
      });
    }
    if (webhookSecret && !looksLikeStripeWebhookSecret(webhookSecret)) {
      errors.push({
        field: "webhookSecret",
        message: "That does not look like a Stripe webhook signing secret (whsec_…).",
      });
    }
    if (errors.length) return invalidFields(errors);

    const keyring = secretKeyringFromEnv();
    if (!keyring) {
      return Response.json(
        {
          error: "secrets_unavailable",
          message:
            "Server secret storage is not configured, so the key cannot be stored safely. Set SECRETS_KEY (or AUTH_SECRET) and try again.",
        },
        { status: 503 },
      );
    }

    // Verify with Stripe BEFORE storing anything: a bad key must never
    // replace a working connection.
    let account;
    try {
      account = await retrieveStripeAccount(secretKey);
    } catch (err) {
      const stripeErr = err instanceof StripeError ? err : null;
      const status = stripeErr?.status === 401 ? 400 : 502;
      return Response.json(
        {
          error: stripeErr?.status === 401 ? "invalid_key" : "stripe_unreachable",
          message:
            stripeErr?.status === 401
              ? "Stripe rejected that key. Check it in your Stripe dashboard and try again."
              : stripeErr?.message ?? "Stripe could not be reached. Try again shortly.",
        },
        { status },
      );
    }

    await savePaymentProvider(getDb(), {
      clubId,
      actorUserId: user.id,
      secretKeySealed: sealSecret(`stripe:secret:${clubId}`, secretKey, keyring),
      publishableKey: publishableKey || null,
      webhookSecretSealed: webhookSecret
        ? sealSecret(`stripe:webhook:${clubId}`, webhookSecret, keyring)
        : null,
      providerAccountId: account.id,
      providerAccountName: account.name,
      livemode: account.livemode,
    });

    const connection = await getPaymentProvider(getDb(), clubId);
    return Response.json({
      ok: true,
      clubId,
      connection,
      // Echo only a masked fingerprint so the admin can confirm which key
      // was saved without the value ever leaving the server.
      keyHint: maskSecret(secretKey),
    });
  });
}

export async function DELETE(_req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["finance.manage"], async ({ clubId, user }) => {
    await disconnectPaymentProvider(getDb(), { clubId, actorUserId: user.id });
    return Response.json({ ok: true, clubId, connection: null });
  });
}
