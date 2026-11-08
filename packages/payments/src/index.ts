/**
 * @teambaze/payments — provider abstraction + Stripe integration.
 *
 * Rules:
 * - A payment is NOT completed until the provider confirms it or an
 *   authorized user verifies a manual payment.
 * - Webhooks require signature validation + idempotent processing.
 * - Payment methods must reflect actual provider/country/currency/account config.
 */

export interface PaymentProvider {
  readonly name: string;
  createPaymentRequest(args: {
    amount: number;
    currency: string;
    category: string;
  }): Promise<{ providerRef: string }>;
  handleWebhook(rawBody: Buffer, signature: string): Promise<void>;
}

/** Phase 5: implement StripePaymentProvider + manual-verification flow. */
export {};
