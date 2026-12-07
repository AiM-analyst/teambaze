/**
 * Per-club payment provider connections and Stripe payment import.
 *
 * A club connects its own Stripe account; money taken on any page (fees,
 * sponsorship, donations, shop) is then readable inside TeamBaze. The
 * import path is idempotent: every Stripe object maps to one
 * `payments.idempotency_key`, so re-syncing the same window never
 * double-counts a penny.
 *
 * Nothing here trusts the caller's club id: every write is scoped to the
 * club that owns the connection row, and an invoice is only ever linked
 * when it belongs to that same club.
 */
import { and, eq, sql } from "drizzle-orm";
import {
  clubMemberships,
  clubPaymentProviders,
  financialTransactions,
  invoices,
  paymentAllocations,
  payments,
  users,
} from "./schema/index.js";
import type { Db } from "./client.js";
import { writeAuditLog } from "./audit.js";

export interface PaymentProviderSummary {
  provider: string;
  status: string;
  publishableKey: string | null;
  providerAccountId: string | null;
  providerAccountName: string | null;
  livemode: boolean;
  hasWebhookSecret: boolean;
  lastVerifiedAt: Date | null;
  lastSyncedAt: Date | null;
  lastSyncError: string | null;
}

export async function getPaymentProvider(
  db: Db,
  clubId: string,
  provider = "stripe",
): Promise<PaymentProviderSummary | null> {
  const [row] = await db
    .select({
      provider: clubPaymentProviders.provider,
      status: clubPaymentProviders.status,
      publishableKey: clubPaymentProviders.publishableKey,
      providerAccountId: clubPaymentProviders.providerAccountId,
      providerAccountName: clubPaymentProviders.providerAccountName,
      livemode: clubPaymentProviders.livemode,
      webhookSecretSealed: clubPaymentProviders.webhookSecretSealed,
      lastVerifiedAt: clubPaymentProviders.lastVerifiedAt,
      lastSyncedAt: clubPaymentProviders.lastSyncedAt,
      lastSyncError: clubPaymentProviders.lastSyncError,
    })
    .from(clubPaymentProviders)
    .where(
      and(
        eq(clubPaymentProviders.clubId, clubId),
        eq(clubPaymentProviders.provider, provider),
      ),
    )
    .limit(1);
  if (!row) return null;
  return {
    provider: row.provider,
    status: row.status,
    publishableKey: row.publishableKey,
    providerAccountId: row.providerAccountId,
    providerAccountName: row.providerAccountName,
    livemode: row.livemode,
    hasWebhookSecret: Boolean(row.webhookSecretSealed),
    lastVerifiedAt: row.lastVerifiedAt,
    lastSyncedAt: row.lastSyncedAt,
    lastSyncError: row.lastSyncError,
  };
}

/** The sealed secret, for server-side use only. Never serialise this. */
export async function getSealedProviderSecret(
  db: Db,
  clubId: string,
  provider = "stripe",
): Promise<{ secretKeySealed: string; webhookSecretSealed: string | null } | null> {
  const [row] = await db
    .select({
      secretKeySealed: clubPaymentProviders.secretKeySealed,
      webhookSecretSealed: clubPaymentProviders.webhookSecretSealed,
    })
    .from(clubPaymentProviders)
    .where(
      and(
        eq(clubPaymentProviders.clubId, clubId),
        eq(clubPaymentProviders.provider, provider),
      ),
    )
    .limit(1);
  return row ?? null;
}

export interface SaveProviderInput {
  clubId: string;
  actorUserId: string;
  provider?: string;
  secretKeySealed: string;
  publishableKey?: string | null;
  webhookSecretSealed?: string | null;
  providerAccountId: string;
  providerAccountName?: string | null;
  livemode: boolean;
}

export async function savePaymentProvider(
  db: Db,
  opts: SaveProviderInput,
): Promise<{ ok: true }> {
  const provider = opts.provider ?? "stripe";
  const now = new Date();
  await db
    .insert(clubPaymentProviders)
    .values({
      clubId: opts.clubId,
      provider,
      secretKeySealed: opts.secretKeySealed,
      publishableKey: opts.publishableKey ?? null,
      webhookSecretSealed: opts.webhookSecretSealed ?? null,
      providerAccountId: opts.providerAccountId,
      providerAccountName: opts.providerAccountName ?? null,
      livemode: opts.livemode,
      status: "connected",
      lastVerifiedAt: now,
      lastSyncError: null,
      connectedBy: opts.actorUserId,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [clubPaymentProviders.clubId, clubPaymentProviders.provider],
      set: {
        secretKeySealed: opts.secretKeySealed,
        publishableKey: opts.publishableKey ?? null,
        webhookSecretSealed: opts.webhookSecretSealed ?? null,
        providerAccountId: opts.providerAccountId,
        providerAccountName: opts.providerAccountName ?? null,
        livemode: opts.livemode,
        status: "connected",
        lastVerifiedAt: now,
        lastSyncError: null,
        connectedBy: opts.actorUserId,
        updatedAt: now,
      },
    });
  await writeAuditLog(db, {
    actorUserId: opts.actorUserId,
    clubId: opts.clubId,
    action: "payment_provider.connected",
    resourceType: "payment_provider",
    resourceId: opts.providerAccountId,
    // Never log the key itself — only which account was connected.
    newValues: { provider, accountId: opts.providerAccountId, livemode: opts.livemode },
  });
  return { ok: true };
}

export async function disconnectPaymentProvider(
  db: Db,
  opts: { clubId: string; actorUserId: string; provider?: string },
): Promise<{ ok: true }> {
  const provider = opts.provider ?? "stripe";
  await db
    .delete(clubPaymentProviders)
    .where(
      and(
        eq(clubPaymentProviders.clubId, opts.clubId),
        eq(clubPaymentProviders.provider, provider),
      ),
    );
  await writeAuditLog(db, {
    actorUserId: opts.actorUserId,
    clubId: opts.clubId,
    action: "payment_provider.disconnected",
    resourceType: "payment_provider",
    resourceId: provider,
  });
  return { ok: true };
}

export async function markProviderSynced(
  db: Db,
  opts: { clubId: string; provider?: string; error?: string | null },
): Promise<void> {
  const provider = opts.provider ?? "stripe";
  await db
    .update(clubPaymentProviders)
    .set({
      lastSyncedAt: new Date(),
      lastSyncError: opts.error ?? null,
      status: opts.error ? "invalid" : "connected",
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(clubPaymentProviders.clubId, opts.clubId),
        eq(clubPaymentProviders.provider, provider),
      ),
    );
}

/* ------------------------------------------------------------------ */
/* Stripe charge import */
/* ------------------------------------------------------------------ */

export interface ImportableCharge {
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
  sourceType: string | null;
}

export interface ImportResult {
  imported: number;
  skipped: number;
  linkedToInvoice: number;
  totalMinor: number;
  currency: string;
}

function chargeStatus(charge: ImportableCharge): "confirmed" | "refunded" | "failed" | "pending" {
  if (charge.refunded || charge.amountRefunded >= charge.amount) return "refunded";
  if (charge.paid) return "confirmed";
  if (charge.status === "failed") return "failed";
  return "pending";
}

/**
 * Import Stripe charges into the club's ledger.
 *
 * Idempotent on `stripe:charge:<id>`. An invoice is linked only when the
 * charge carries `metadata.invoice_id` (or `metadata.invoice_number`) that
 * resolves to an invoice in THIS club — never by guessing from amounts.
 */
export async function importStripeCharges(
  db: Db,
  opts: { clubId: string; actorUserId: string | null; charges: ImportableCharge[] },
): Promise<ImportResult> {
  const result: ImportResult = {
    imported: 0,
    skipped: 0,
    linkedToInvoice: 0,
    totalMinor: 0,
    currency: "GBP",
  };
  if (opts.charges.length === 0) return result;

  // Resolve payer emails to club members once, not per charge.
  const emails = [
    ...new Set(
      opts.charges
        .map((c) => (c.billingEmail ?? c.receiptEmail ?? "").trim().toLowerCase())
        .filter(Boolean),
    ),
  ];
  const payerByEmail = new Map<string, string>();
  if (emails.length > 0) {
    const rows = await db
      .select({ userId: users.id, email: users.normalizedEmail })
      .from(users)
      .innerJoin(clubMemberships, eq(clubMemberships.userId, users.id))
      .where(and(eq(clubMemberships.clubId, opts.clubId), sql`${users.normalizedEmail} IN ${emails}`));
    for (const row of rows) payerByEmail.set(row.email, row.userId);
  }

  for (const charge of opts.charges) {
    const idempotencyKey = `stripe:charge:${charge.id}`;
    const [existing] = await db
      .select({ id: payments.id })
      .from(payments)
      .where(eq(payments.idempotencyKey, idempotencyKey))
      .limit(1);
    if (existing) {
      result.skipped += 1;
      continue;
    }

    const status = chargeStatus(charge);
    const email = (charge.billingEmail ?? charge.receiptEmail ?? "").trim().toLowerCase();
    const payerUserId = email ? payerByEmail.get(email) ?? null : null;

    // Optional invoice link, strictly within this club.
    let invoice: { id: string; amountDue: number; amountPaid: number } | null = null;
    const invoiceId = charge.metadata.invoice_id;
    const invoiceNumber = charge.metadata.invoice_number;
    if (invoiceId || invoiceNumber) {
      const [row] = await db
        .select({ id: invoices.id, amountDue: invoices.amountDue, amountPaid: invoices.amountPaid })
        .from(invoices)
        .where(
          and(
            eq(invoices.clubId, opts.clubId),
            invoiceId ? eq(invoices.id, invoiceId) : eq(invoices.invoiceNumber, invoiceNumber!),
          ),
        )
        .limit(1);
      if (row) invoice = row;
    }

    await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(payments)
        .values({
          clubId: opts.clubId,
          payerUserId,
          currency: charge.currency,
          amount: charge.amount,
          method: "stripe",
          status,
          providerReference: charge.paymentIntentId ?? charge.id,
          idempotencyKey,
          receivedAt: new Date(charge.created * 1000),
          updatedAt: new Date(),
        })
        .returning({ id: payments.id });

      if (invoice && status === "confirmed") {
        const applied = Math.min(charge.amount, Math.max(invoice.amountDue - invoice.amountPaid, 0));
        if (applied > 0) {
          await tx.insert(paymentAllocations).values({
            paymentId: created.id,
            invoiceId: invoice.id,
            amount: applied,
          });
          const paid = invoice.amountPaid + applied;
          await tx
            .update(invoices)
            .set({
              amountPaid: paid,
              status: paid >= invoice.amountDue ? "paid" : "partially_paid",
              updatedAt: new Date(),
            })
            .where(eq(invoices.id, invoice.id));
          result.linkedToInvoice += 1;
        }
      }

      await tx
        .insert(financialTransactions)
        .values({
          clubId: opts.clubId,
          paymentId: created.id,
          invoiceId: invoice?.id ?? null,
          amount: charge.amount,
          currency: charge.currency,
          direction: status === "refunded" ? "debit" : "credit",
          providerReference: charge.id,
          idempotencyKey: `txn:stripe:${charge.id}`,
          recordedBy: opts.actorUserId,
        })
        .onConflictDoNothing({ target: financialTransactions.idempotencyKey });
    });

    result.imported += 1;
    if (status === "confirmed") {
      result.totalMinor += charge.amount;
      result.currency = charge.currency;
    }
  }

  if (result.imported > 0) {
    await writeAuditLog(db, {
      actorUserId: opts.actorUserId,
      clubId: opts.clubId,
      action: "payment_provider.synced",
      resourceType: "payment_provider",
      resourceId: "stripe",
      newValues: {
        imported: result.imported,
        skipped: result.skipped,
        linkedToInvoice: result.linkedToInvoice,
      },
    });
  }
  return result;
}
