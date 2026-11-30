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
import {
  invitationStatusEnum,
  registrationApplicationStatusEnum,
  registrationTypeEnum,
} from "./enums.js";
import { clubs } from "./clubs.js";
import { teams } from "./teams.js";
import { users } from "./users.js";

/**
 * Staff profiles reuse the central users table — no parallel account system.
 * Assignment to duties happens via membership_roles + these records.
 */
export const staffProfiles = pgTable(
  "staff_profiles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    clubId: uuid("club_id")
      .notNull()
      .references(() => clubs.id, { onDelete: "cascade" }),
    jobTitle: varchar("job_title", { length: 120 }),
    department: varchar("department", { length: 120 }),
    bio: text("bio"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("staff_profiles_club_idx").on(t.clubId),
    uniqueIndex("staff_profiles_user_club_unique").on(t.userId, t.clubId),
  ],
);

/**
 * Staff invitations: tied to an invited email, single-use hashed token,
 * expiring. Never reusable public codes; never grant admin by default —
 * the intended role is recorded and approved through membership flow.
 */
export const invitations = pgTable(
  "invitations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clubId: uuid("club_id")
      .notNull()
      .references(() => clubs.id, { onDelete: "cascade" }),
    invitedEmail: varchar("invited_email", { length: 255 }).notNull(),
    invitedByUserId: uuid("invited_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    intendedRole: varchar("intended_role", { length: 64 }).notNull(),
    intendedTeamId: uuid("intended_team_id").references(() => teams.id, {
      onDelete: "set null",
    }),
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    invitationStatus: invitationStatusEnum("invitation_status").notNull().default("pending"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("invitations_club_id_idx").on(t.clubId),
    index("invitations_invited_email_idx").on(t.invitedEmail),
    index("invitations_expires_at_idx").on(t.expiresAt),
  ],
);

/**
 * Public registration codes: hashed, usage-limited, expiring. They select
 * an allowed registration ROUTE only — never privileged roles.
 */
export const registrationCodes = pgTable(
  "registration_codes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clubId: uuid("club_id")
      .notNull()
      .references(() => clubs.id, { onDelete: "cascade" }),
    codeHash: text("code_hash").notNull(),
    registrationType: registrationTypeEnum("registration_type").notNull(),
    usageLimit: integer("usage_limit"),
    usageCount: integer("usage_count").notNull().default(0),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    active: boolean("active").notNull().default(true),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("registration_codes_club_idx").on(t.clubId)],
);

/** Registration applications: pending → approved/rejected/cancelled with audit trail. */
export const registrationApplications = pgTable(
  "registration_applications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clubId: uuid("club_id")
      .notNull()
      .references(() => clubs.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    registrationType: registrationTypeEnum("registration_type").notNull(),
    registrationCodeId: uuid("registration_code_id").references(() => registrationCodes.id, {
      onDelete: "set null",
    }),
    status: registrationApplicationStatusEnum("status").notNull().default("pending"),
    reviewNotes: text("review_notes"),
    reviewedBy: uuid("reviewed_by").references(() => users.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("registration_applications_club_idx").on(t.clubId),
    index("registration_applications_status_idx").on(t.status),
  ],
);

export type Invitation = typeof invitations.$inferSelect;
export type RegistrationCode = typeof registrationCodes.$inferSelect;
