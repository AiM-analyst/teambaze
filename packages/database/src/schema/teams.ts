import {
  date,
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
  guardianVerificationStatusEnum,
  playerProfileStatusEnum,
  teamMembershipStatusEnum,
  teamStatusEnum,
} from "./enums.js";
import { clubs } from "./clubs.js";
import { sports } from "./sports.js";
import { users } from "./users.js";

export const teams = pgTable(
  "teams",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clubId: uuid("club_id")
      .notNull()
      .references(() => clubs.id, { onDelete: "cascade" }),
    sportId: uuid("sport_id").references(() => sports.id, { onDelete: "set null" }),
    name: varchar("name", { length: 200 }).notNull(),
    slug: varchar("slug", { length: 120 }).notNull(),
    description: text("description"),
    ageGroup: varchar("age_group", { length: 64 }),
    genderCategory: varchar("gender_category", { length: 64 }),
    teamType: varchar("team_type", { length: 64 }),
    status: teamStatusEnum("status").notNull().default("active"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("teams_club_id_idx").on(t.clubId),
    uniqueIndex("teams_club_slug_unique").on(t.clubId, t.slug),
  ],
);

/** History-preserving team membership: rows are closed (left_at/status), never deleted. */
export const teamMemberships = pgTable(
  "team_memberships",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clubId: uuid("club_id")
      .notNull()
      .references(() => clubs.id, { onDelete: "cascade" }),
    teamId: uuid("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    membershipType: varchar("membership_type", { length: 32 }).notNull().default("player"),
    jerseyNumber: integer("jersey_number"),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
    leftAt: timestamp("left_at", { withTimezone: true }),
    status: teamMembershipStatusEnum("status").notNull().default("active"),
  },
  (t) => [
    index("team_memberships_team_id_idx").on(t.teamId),
    index("team_memberships_user_id_idx").on(t.userId),
    index("team_memberships_club_id_idx").on(t.clubId),
  ],
);

/**
 * Player profile per club. Medical/safeguarding detail stays OUT of this
 * table — stricter-access tables can reference it when genuinely required.
 */
export const playerProfiles = pgTable(
  "player_profiles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    clubId: uuid("club_id")
      .notNull()
      .references(() => clubs.id, { onDelete: "cascade" }),
    dateOfBirth: date("date_of_birth"),
    playerNumber: varchar("player_number", { length: 32 }),
    dominantHand: varchar("dominant_hand", { length: 16 }),
    playingPosition: varchar("playing_position", { length: 100 }),
    profileStatus: playerProfileStatusEnum("profile_status").notNull().default("active"),
    emergencyContactReference: text("emergency_contact_reference"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("player_profiles_club_id_idx").on(t.clubId),
    uniqueIndex("player_profiles_user_club_unique").on(t.userId, t.clubId),
  ],
);

/**
 * Parent/guardian links. A parent sees ONLY linked children; verification
 * is required before access is granted; stale links are revoked, not deleted.
 */
export const parentGuardianRelationships = pgTable(
  "parent_guardian_relationships",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    parentUserId: uuid("parent_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    childUserId: uuid("child_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    clubId: uuid("club_id")
      .notNull()
      .references(() => clubs.id, { onDelete: "cascade" }),
    relationshipType: varchar("relationship_type", { length: 64 }).notNull().default("parent"),
    verificationStatus: guardianVerificationStatusEnum("verification_status")
      .notNull()
      .default("pending"),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    verifiedBy: uuid("verified_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("guardian_parent_idx").on(t.parentUserId),
    index("guardian_child_idx").on(t.childUserId),
    index("guardian_club_idx").on(t.clubId),
    uniqueIndex("guardian_unique").on(t.parentUserId, t.childUserId, t.clubId),
  ],
);

export type Team = typeof teams.$inferSelect;
