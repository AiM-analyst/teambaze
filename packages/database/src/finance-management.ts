/**
 * Finance v1 — invoices and manual payments.
 *
 * Money is INTEGER minor units throughout; no floats ever touch a stored
 * amount. Manual payments (bank transfer / cash) are first-class: they work
 * with no payment provider configured, which is what a club actually needs
 * on day one. Every write is club-scoped and audited.
 */
import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import {
  clubMemberships,
  financialTransactions,
  invoices,
  paymentAllocations,
  payments,
} from "./schema/index.js";
import type { Db } from "./client.js";
import { writeAuditLog } from "./audit.js";

export const MANUAL_PAYMENT_METHODS = [
  "manual_bank_transfer",
  "manual_cash",
  "manual_other",
] as const;
export type ManualPaymentMethod = (typeof MANUAL_PAYMENT_METHODS)[number];

export interface InvoiceSummary {
  id: string;
  invoiceNumber: string;
  billedUserId: string | null;
  billedName: string | null;
  currency: string;
  amountDue: number;
  amountPaid: number;
  status: string;
  issuedAt: Date | null;
  dueAt: Date | null;
  createdAt: Date;
}

export interface PaymentSummary {
  id: string;
  amount: number;
  currency: string;
  method: string;
  status: string;
  providerReference: string | null;
  receivedAt: Date | null;
  createdAt: Date;
  payerName: string | null;
}

export async function listClubInvoices(db: Db, clubId: string): Promise<InvoiceSummary[]> {
  const rows = await db.execute(sql`
    SELECT i.id, i.invoice_number, i.billed_user_id, i.currency, i.amount_due,
           i.amount_paid, i.status, i.issued_at, i.due_at, i.created_at,
           nullif(trim(coalesce(u.display_name, concat_ws(' ', u.first_name, u.last_name), '')), '') AS billed_name
    FROM invoices i
    LEFT JOIN users u ON u.id = i.billed_user_id
    WHERE i.club_id = ${clubId}
    ORDER BY i.created_at DESC
    LIMIT 200
  `);
  return (rows as unknown as Array<Record<string, unknown>>).map((row) => ({
    id: String(row.id),
    invoiceNumber: String(row.invoice_number),
    billedUserId: row.billed_user_id ? String(row.billed_user_id) : null,
    billedName: row.billed_name ? String(row.billed_name) : null,
    currency: String(row.currency),
    amountDue: Number(row.amount_due),
    amountPaid: Number(row.amount_paid),
    status: String(row.status),
    issuedAt: row.issued_at ? new Date(String(row.issued_at)) : null,
    dueAt: row.due_at ? new Date(String(row.due_at)) : null,
    createdAt: new Date(String(row.created_at)),
  }));
}

export async function listClubPayments(db: Db, clubId: string): Promise<PaymentSummary[]> {
  const rows = await db.execute(sql`
    SELECT p.id, p.amount, p.currency, p.method, p.status, p.provider_reference,
           p.received_at, p.created_at,
           nullif(trim(coalesce(u.display_name, concat_ws(' ', u.first_name, u.last_name), '')), '') AS payer_name
    FROM payments p
    LEFT JOIN users u ON u.id = p.payer_user_id
    WHERE p.club_id = ${clubId}
    ORDER BY p.created_at DESC
    LIMIT 200
  `);
  return (rows as unknown as Array<Record<string, unknown>>).map((row) => ({
    id: String(row.id),
    amount: Number(row.amount),
    currency: String(row.currency),
    method: String(row.method),
    status: String(row.status),
    providerReference: row.provider_reference ? String(row.provider_reference) : null,
    receivedAt: row.received_at ? new Date(String(row.received_at)) : null,
    createdAt: new Date(String(row.created_at)),
    payerName: row.payer_name ? String(row.payer_name) : null,
  }));
}

export type InvoiceWriteResult =
  | { ok: true; invoiceId: string; invoiceNumber: string }
  | { ok: false; code: "not_a_club_member" | "invalid_amount" | "invalid_due_date" };

export interface InvoiceInput {
  billedUserId?: string | null;
  amountDue: number;
  currency?: string;
  dueAt?: string | null;
  issue?: boolean;
}

/** Next invoice number for the club, e.g. INV-2026-0007. */
async function nextInvoiceNumber(db: Db, clubId: string): Promise<string> {
  const year = new Date().getUTCFullYear();
  const rows = (await db.execute(sql`
    SELECT count(*)::int AS total FROM invoices
    WHERE club_id = ${clubId} AND invoice_number LIKE ${`INV-${year}-%`}
  `)) as unknown as Array<{ total: number }>;
  const next = Number(rows[0]?.total ?? 0) + 1;
  return `INV-${year}-${String(next).padStart(4, "0")}`;
}

export async function createClubInvoice(
  db: Db,
  opts: { clubId: string; actorUserId: string; input: InvoiceInput },
): Promise<InvoiceWriteResult> {
  const amountDue = Math.round(opts.input.amountDue);
  if (!Number.isFinite(amountDue) || amountDue <= 0) return { ok: false, code: "invalid_amount" };

  let dueAt: Date | null = null;
  if (opts.input.dueAt) {
    const parsed = new Date(opts.input.dueAt);
    if (Number.isNaN(parsed.getTime())) return { ok: false, code: "invalid_due_date" };
    dueAt = parsed;
  }

  if (opts.input.billedUserId) {
    const [member] = await db
      .select({ id: clubMemberships.id })
      .from(clubMemberships)
      .where(
        and(
          eq(clubMemberships.clubId, opts.clubId),
          eq(clubMemberships.userId, opts.input.billedUserId),
        ),
      )
      .limit(1);
    if (!member) return { ok: false, code: "not_a_club_member" };
  }

  return db.transaction(async (tx) => {
    // Serialise numbering per club so two concurrent invoices cannot pick the
    // same number and collide on the (club_id, invoice_number) unique index.
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`invoice:${opts.clubId}`}))`);
    const invoiceNumber = await nextInvoiceNumber(tx as unknown as Db, opts.clubId);
    const issue = opts.input.issue !== false;
    const [created] = await tx
      .insert(invoices)
      .values({
        clubId: opts.clubId,
        invoiceNumber,
        billedUserId: opts.input.billedUserId ?? null,
        currency: opts.input.currency ?? "GBP",
        amountDue,
        amountPaid: 0,
        status: issue ? "issued" : "draft",
        issuedAt: issue ? new Date() : null,
        dueAt,
        createdBy: opts.actorUserId,
        updatedAt: new Date(),
      })
      .returning({ id: invoices.id });
    await writeAuditLog(tx, {
      actorUserId: opts.actorUserId,
      clubId: opts.clubId,
      action: "invoice.created",
      resourceType: "invoice",
      resourceId: created.id,
      newValues: { invoiceNumber, amountDue, currency: opts.input.currency ?? "GBP" },
    });
    return { ok: true, invoiceId: created.id, invoiceNumber } as const;
  });
}

export type PaymentWriteResult =
  | { ok: true; paymentId: string }
  | { ok: false; code: "invalid_amount" | "invalid_method" | "invoice_not_found" | "overpayment" };

export interface PaymentInput {
  amount: number;
  method: string;
  invoiceId?: string | null;
  payerUserId?: string | null;
  providerReference?: string | null;
  receivedAt?: string | null;
}

/**
 * Record a manual payment. When an invoice is supplied the payment is
 * allocated to it and the invoice's paid total/status are recomputed in the
 * same transaction — the two can never disagree.
 */
export async function recordManualPayment(
  db: Db,
  opts: { clubId: string; actorUserId: string; input: PaymentInput },
): Promise<PaymentWriteResult> {
  const amount = Math.round(opts.input.amount);
  if (!Number.isFinite(amount) || amount <= 0) return { ok: false, code: "invalid_amount" };
  if (!MANUAL_PAYMENT_METHODS.includes(opts.input.method as ManualPaymentMethod)) {
    return { ok: false, code: "invalid_method" };
  }

  return db.transaction(async (tx) => {
    let invoice: { id: string; amountDue: number; amountPaid: number } | null = null;
    if (opts.input.invoiceId) {
      const [row] = await tx
        .select({
          id: invoices.id,
          amountDue: invoices.amountDue,
          amountPaid: invoices.amountPaid,
        })
        .from(invoices)
        .where(and(eq(invoices.id, opts.input.invoiceId), eq(invoices.clubId, opts.clubId)))
        .limit(1);
      if (!row) return { ok: false, code: "invoice_not_found" } as const;
      if (row.amountPaid + amount > row.amountDue) {
        return { ok: false, code: "overpayment" } as const;
      }
      invoice = row;
    }

    const receivedAt = opts.input.receivedAt ? new Date(opts.input.receivedAt) : new Date();
    const [created] = await tx
      .insert(payments)
      .values({
        clubId: opts.clubId,
        payerUserId: opts.input.payerUserId ?? null,
        currency: "GBP",
        amount,
        method: opts.input.method as ManualPaymentMethod,
        status: "manually_verified",
        providerReference: opts.input.providerReference ?? null,
        idempotencyKey: `manual:${opts.clubId}:${randomUUID()}`,
        receivedAt: Number.isNaN(receivedAt.getTime()) ? new Date() : receivedAt,
        verifiedBy: opts.actorUserId,
        updatedAt: new Date(),
      })
      .returning({ id: payments.id });

    if (invoice) {
      await tx.insert(paymentAllocations).values({
        paymentId: created.id,
        invoiceId: invoice.id,
        amount,
      });
      const paid = invoice.amountPaid + amount;
      await tx
        .update(invoices)
        .set({
          amountPaid: paid,
          status: paid >= invoice.amountDue ? "paid" : "partially_paid",
          updatedAt: new Date(),
        })
        .where(eq(invoices.id, invoice.id));
    }

    await tx.insert(financialTransactions).values({
      clubId: opts.clubId,
      paymentId: created.id,
      invoiceId: invoice?.id ?? null,
      amount,
      currency: "GBP",
      direction: "credit",
      providerReference: opts.input.providerReference ?? null,
      idempotencyKey: `txn:${created.id}`,
      recordedBy: opts.actorUserId,
    });

    await writeAuditLog(tx, {
      actorUserId: opts.actorUserId,
      clubId: opts.clubId,
      action: "payment.recorded",
      resourceType: "payment",
      resourceId: created.id,
      newValues: { amount, method: opts.input.method, invoiceId: invoice?.id ?? null },
    });
    return { ok: true, paymentId: created.id } as const;
  });
}

/** Members who can be billed — used by the invoice form's picker. */
export async function listBillableMembers(
  db: Db,
  clubId: string,
): Promise<Array<{ userId: string; name: string; email: string }>> {
  const rows = await db.execute(sql`
    SELECT m.user_id, u.email,
           nullif(trim(coalesce(u.display_name, concat_ws(' ', u.first_name, u.last_name), '')), '') AS name
    FROM club_memberships m
    JOIN users u ON u.id = m.user_id
    WHERE m.club_id = ${clubId} AND m.membership_status = 'active'
    ORDER BY u.last_name, u.first_name
    LIMIT 500
  `);
  return (rows as unknown as Array<Record<string, unknown>>).map((row) => ({
    userId: String(row.user_id),
    name: row.name ? String(row.name) : String(row.email),
    email: String(row.email),
  }));
}
