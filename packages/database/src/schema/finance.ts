import {
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import {
  invoiceStatusEnum,
  paymentMethodEnum,
  paymentStatusEnum,
  refundStatusEnum,
} from "./enums.js";
import { clubs } from "./clubs.js";
import { users } from "./users.js";

/**
 * Financial architecture.
 *
 * Money is stored as INTEGER minor units (pence/cents) — never floats.
 * Every record carries club_id. Stripe is referenced by provider IDs but
 * the schema never depends on Stripe: manual payments work identically.
 * Idempotency keys prevent double-processing of provider webhooks.
 */

export const financialCategories = pgTable(
  "financial_categories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clubId: uuid("club_id")
      .notNull()
      .references(() => clubs.id, { onDelete: "cascade" }),
    key: varchar("key", { length: 64 }).notNull(),
    name: varchar("name", { length: 120 }).notNull(),
    description: text("description"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("financial_categories_club_idx").on(t.clubId),
    uniqueIndex("financial_categories_club_key_unique").on(t.clubId, t.key),
  ],
);

export const invoices = pgTable(
  "invoices",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clubId: uuid("club_id")
      .notNull()
      .references(() => clubs.id, { onDelete: "restrict" }),
    reason: varchar("reason", { length: 160 }),
    invoiceNumber: varchar("invoice_number", { length: 64 }).notNull(),
    billedUserId: uuid("billed_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    categoryId: uuid("category_id").references(() => financialCategories.id, {
      onDelete: "set null",
    }),
    currency: varchar("currency", { length: 3 }).notNull().default("GBP"),
    /** Total in minor units. */
    amountDue: integer("amount_due").notNull(),
    amountPaid: integer("amount_paid").notNull().default(0),
    status: invoiceStatusEnum("status").notNull().default("draft"),
    issuedAt: timestamp("issued_at", { withTimezone: true }),
    dueAt: timestamp("due_at", { withTimezone: true }),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("invoices_club_id_idx").on(t.clubId),
    index("invoices_status_idx").on(t.status),
    index("invoices_billed_user_idx").on(t.billedUserId),
    uniqueIndex("invoices_club_number_unique").on(t.clubId, t.invoiceNumber),
  ],
);

export const invoiceItems = pgTable(
  "invoice_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    invoiceId: uuid("invoice_id")
      .notNull()
      .references(() => invoices.id, { onDelete: "cascade" }),
    description: varchar("description", { length: 255 }).notNull(),
    quantity: integer("quantity").notNull().default(1),
    /** Unit price in minor units. */
    unitAmount: integer("unit_amount").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("invoice_items_invoice_idx").on(t.invoiceId)],
);

export const payments = pgTable(
  "payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clubId: uuid("club_id")
      .notNull()
      .references(() => clubs.id, { onDelete: "restrict" }),
    reason: varchar("reason", { length: 160 }),
    payerUserId: uuid("payer_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    currency: varchar("currency", { length: 3 }).notNull().default("GBP"),
    /** Amount in minor units. */
    amount: integer("amount").notNull(),
    method: paymentMethodEnum("method").notNull().default("stripe"),
    status: paymentStatusEnum("status").notNull().default("pending"),
    /** Stripe payment_intent id / manual receipt ref. Never card numbers. */
    providerReference: varchar("provider_reference", { length: 255 }),
    idempotencyKey: varchar("idempotency_key", { length: 255 }).notNull().unique(),
    receivedAt: timestamp("received_at", { withTimezone: true }),
    verifiedBy: uuid("verified_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("payments_club_id_idx").on(t.clubId),
    index("payments_status_idx").on(t.status),
    index("payments_provider_ref_idx").on(t.providerReference),
  ],
);

/** Links payments to the invoices they settle (partial payments supported). */
export const paymentAllocations = pgTable(
  "payment_allocations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    paymentId: uuid("payment_id")
      .notNull()
      .references(() => payments.id, { onDelete: "cascade" }),
    invoiceId: uuid("invoice_id")
      .notNull()
      .references(() => invoices.id, { onDelete: "restrict" }),
    amount: integer("amount").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("payment_allocations_invoice_idx").on(t.invoiceId)],
);

export const paymentPlans = pgTable(
  "payment_plans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clubId: uuid("club_id")
      .notNull()
      .references(() => clubs.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    invoiceId: uuid("invoice_id").references(() => invoices.id, { onDelete: "set null" }),
    totalAmount: integer("total_amount").notNull(),
    instalments: integer("instalments").notNull().default(1),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("payment_plans_club_idx").on(t.clubId)],
);

export const sponsorships = pgTable(
  "sponsorships",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clubId: uuid("club_id")
      .notNull()
      .references(() => clubs.id, { onDelete: "cascade" }),
    sponsorName: varchar("sponsor_name", { length: 200 }).notNull(),
    amount: integer("amount"),
    currency: varchar("currency", { length: 3 }).notNull().default("GBP"),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("sponsorships_club_idx").on(t.clubId)],
);

export const donations = pgTable(
  "donations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clubId: uuid("club_id")
      .notNull()
      .references(() => clubs.id, { onDelete: "restrict" }),
    donorUserId: uuid("donor_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    amount: integer("amount").notNull(),
    currency: varchar("currency", { length: 3 }).notNull().default("GBP"),
    paymentId: uuid("payment_id").references(() => payments.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("donations_club_idx").on(t.clubId)],
);

export const refunds = pgTable(
  "refunds",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clubId: uuid("club_id")
      .notNull()
      .references(() => clubs.id, { onDelete: "restrict" }),
    paymentId: uuid("payment_id")
      .notNull()
      .references(() => payments.id, { onDelete: "restrict" }),
    amount: integer("amount").notNull(),
    status: refundStatusEnum("status").notNull().default("pending"),
    providerReference: varchar("provider_reference", { length: 255 }),
    processedBy: uuid("processed_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("refunds_club_idx").on(t.clubId)],
);

/**
 * Double-entry-friendly transaction ledger. Financial history is NEVER
 * deleted when a club is removed — invoices/payments use RESTRICT above,
 * and this ledger is append-only.
 */
export const financialTransactions = pgTable(
  "financial_transactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clubId: uuid("club_id")
      .notNull()
      .references(() => clubs.id, { onDelete: "restrict" }),
    categoryId: uuid("category_id").references(() => financialCategories.id, {
      onDelete: "set null",
    }),
    paymentId: uuid("payment_id").references(() => payments.id, {
      onDelete: "set null",
    }),
    invoiceId: uuid("invoice_id").references(() => invoices.id, {
      onDelete: "set null",
    }),
    amount: integer("amount").notNull(),
    currency: varchar("currency", { length: 3 }).notNull().default("GBP"),
    direction: varchar("direction", { length: 16 }).notNull(),
    providerReference: varchar("provider_reference", { length: 255 }),
    idempotencyKey: varchar("idempotency_key", { length: 255 }).notNull().unique(),
    recordedBy: uuid("recorded_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("financial_transactions_club_idx").on(t.clubId),
    index("financial_transactions_created_idx").on(t.createdAt),
  ],
);

export type Invoice = typeof invoices.$inferSelect;
export type Payment = typeof payments.$inferSelect;
