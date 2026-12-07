import { sql } from "drizzle-orm";
import {
  index,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { membershipStatusEnum, membershipTypeEnum } from "./enums.js";
import { clubs } from "./clubs.js";
import { users } from "./users.js";

/**
 * Links a central user to a club tenant. A user may belong to many clubs;
 * roles are attached via membership_roles (see roles.ts), never stored here.
 *
 * Partial unique index (one ACTIVE membership per user+club) is enforced in
 * SQL migration 0001 (filtered unique indexes need raw SQL).
 */
export const clubMemberships = pgTable(
  "club_memberships",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clubId: uuid("club_id")
      .notNull()
      .references(() => clubs.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    membershipNumber: varchar("membership_number", { length: 32 }),
    membershipStatus: membershipStatusEnum("membership_status")
      .notNull()
      .default("pending"),
    membershipType: membershipTypeEnum("membership_type").notNull().default("general"),
    joinedAt: timestamp("joined_at", { withTimezone: true }),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    approvedBy: uuid("approved_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("club_memberships_club_id_idx").on(t.clubId),
    index("club_memberships_user_id_idx").on(t.userId),
    index("club_memberships_status_idx").on(t.membershipStatus),
    uniqueIndex("club_memberships_number_unique").on(t.clubId, t.membershipNumber),
    uniqueIndex("club_memberships_active_unique").on(t.clubId, t.userId).where(sql`${t.membershipStatus} = 'active'`),
  ],
);

export type ClubMembership = typeof clubMemberships.$inferSelect;
