import {
  boolean,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { accountStatusEnum } from "./enums.js";

/**
 * Central identity. One row per human, regardless of how many clubs
 * they belong to or which roles they hold. Never duplicate per role.
 */
export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    firstName: varchar("first_name", { length: 100 }),
    lastName: varchar("last_name", { length: 100 }),
    displayName: varchar("display_name", { length: 200 }),
    // Case-insensitive uniqueness enforced by expression index below
    // (avoids requiring the citext extension in every environment).
    email: varchar("email", { length: 255 }).notNull(),
    normalizedEmail: varchar("normalized_email", { length: 255 }).notNull().unique(),
    emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
    phoneNumber: varchar("phone_number", { length: 32 }),
    phoneVerifiedAt: timestamp("phone_verified_at", { withTimezone: true }),
    // Only used by the built-in credential path. Null when an external
    // provider (e.g. Composio-validated flow) owns credentials.
    passwordHash: text("password_hash"),
    profileImageUrl: text("profile_image_url"),
    accountStatus: accountStatusEnum("account_status").notNull().default("active"),
    mfaEnabled: boolean("mfa_enabled").notNull().default(false),
    /** AES-256-GCM sealed TOTP secret — useless without MFA_SECRET_KEY. */
    mfaSecretEncrypted: text("mfa_secret_encrypted"),
    /** Set only after a code proved the secret; drives the "enrolled" UI. */
    mfaEnrolledAt: timestamp("mfa_enrolled_at", { withTimezone: true }),
    /** Last accepted TOTP counter — rejects replays inside the 30s window. */
    mfaLastUsedStep: integer("mfa_last_used_step"),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [
    index("users_email_idx").on(t.email),
    uniqueIndex("users_email_ci_unique").on(sql`lower(${t.email})`),
    index("users_account_status_idx").on(t.accountStatus),
  ],
);

/** Long-lived sessions for the built-in auth path. Secrets stored as hashes. */
export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    sessionTokenHash: text("session_token_hash").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    ipAddress: varchar("ip_address", { length: 64 }),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("sessions_user_id_idx").on(t.userId)],
);

/** External identity-provider links (Composio-validated or future providers). */
export const externalIdentities = pgTable(
  "external_identities",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    provider: varchar("provider", { length: 64 }).notNull(),
    providerSubject: varchar("provider_subject", { length: 255 }).notNull(),
    /** Email the provider asserted at link time — audit trail only. */
    providerEmail: varchar("provider_email", { length: 255 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("external_identities_user_id_idx").on(t.userId),
    // One provider account maps to exactly one local user.
    uniqueIndex("external_identities_provider_subject_unique").on(
      t.provider,
      t.providerSubject,
    ),
  ],
);

/**
 * MFA recovery codes: SHA-256 hashes, single-use, regenerated on re-enrolment
 * and deleted on disable. The plaintext exists only in the enrollment response.
 */
export const mfaRecoveryCodes = pgTable(
  "mfa_recovery_codes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    codeHash: text("code_hash").notNull().unique(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("mfa_recovery_codes_user_id_idx").on(t.userId)],
);

/**
 * Single-use, expiring, hashed tokens for email verification,
 * email-change confirmation, and generic verification flows.
 * Raw tokens are never stored — only SHA-256 hashes.
 */
export const verificationTokens = pgTable(
  "verification_tokens",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    purpose: varchar("purpose", { length: 64 }).notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("verification_tokens_user_id_idx").on(t.userId),
    index("verification_tokens_expires_at_idx").on(t.expiresAt),
  ],
);

/** Single-use password-reset tokens (hashed, expiring). */
export const passwordResets = pgTable("password_resets", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  consumedAt: timestamp("consumed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Email-change requests: new address pending re-verification. */
export const emailChangeRequests = pgTable("email_change_requests", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  newEmail: varchar("new_email", { length: 255 }).notNull(),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  consumedAt: timestamp("consumed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Append-only login / account-security event log. */
export const loginSecurityEvents = pgTable(
  "login_security_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    eventType: varchar("event_type", { length: 64 }).notNull(),
    ipAddress: varchar("ip_address", { length: 64 }),
    userAgent: text("user_agent"),
    metadata: text("metadata"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("login_security_events_user_id_idx").on(t.userId)],
);

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
