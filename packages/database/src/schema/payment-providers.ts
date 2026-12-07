import {
  boolean,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { clubs } from "./clubs.js";
import { users } from "./users.js";

/**
 * Per-club payment provider connections.
 *
 * A club connects its OWN Stripe account so money taken on any page
 * (membership fees, sponsorship, donations, shop) lands in the club's
 * account and its details are readable inside TeamBaze without a trip to
 * the Stripe dashboard.
 *
 * Secrets are sealed with AES-256-GCM before they reach the database
 * (see @teambaze/auth sealSecret). A row can never hold a plaintext key:
 * when no sealing key is configured the write path refuses instead.
 *
 * `providerAccountId` is Stripe's `acct_…` id — the tenant boundary for
 * every sync. A sync may only ever read the account this row names.
 */
export const clubPaymentProviders = pgTable(
  "club_payment_providers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clubId: uuid("club_id")
      .notNull()
      .references(() => clubs.id, { onDelete: "cascade" }),
    provider: varchar("provider", { length: 32 }).notNull().default("stripe"),
    /** Sealed Stripe secret key (sk_live_… / sk_test_…). Never returned to a client. */
    secretKeySealed: text("secret_key_sealed").notNull(),
    /** Publishable key (pk_…) — safe to expose, used by checkout pages. */
    publishableKey: varchar("publishable_key", { length: 255 }),
    /** Sealed webhook signing secret (whsec_…). */
    webhookSecretSealed: text("webhook_secret_sealed"),
    providerAccountId: varchar("provider_account_id", { length: 255 }),
    providerAccountName: varchar("provider_account_name", { length: 255 }),
    livemode: boolean("livemode").notNull().default(false),
    /** connected | invalid | disconnected */
    status: varchar("status", { length: 32 }).notNull().default("connected"),
    lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }),
    lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
    lastSyncError: text("last_sync_error"),
    connectedBy: uuid("connected_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("club_payment_providers_club_provider_unique").on(t.clubId, t.provider),
    index("club_payment_providers_club_idx").on(t.clubId),
  ],
);

export type ClubPaymentProvider = typeof clubPaymentProviders.$inferSelect;
