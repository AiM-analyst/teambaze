import {
  index,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { clubStatusEnum } from "./enums.js";
import { sports } from "./sports.js";
import { users } from "./users.js";

/**
 * A club IS the tenant. Every club-owned row in the database carries
 * club_id pointing here. Cross-club access is denied at the app layer
 * (see src/tenant.ts + docs/MULTI-TENANT-SECURITY.md).
 */
export const clubs = pgTable(
  "clubs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: varchar("name", { length: 200 }).notNull(),
    slug: varchar("slug", { length: 100 }).notNull().unique(),
    legalName: varchar("legal_name", { length: 255 }),
    description: text("description"),
    logoUrl: text("logo_url"),
    coverImageUrl: text("cover_image_url"),
    primaryColour: varchar("primary_colour", { length: 16 }),
    secondaryColour: varchar("secondary_colour", { length: 16 }),
    contactEmail: varchar("contact_email", { length: 255 }),
    contactPhone: varchar("contact_phone", { length: 32 }),
    websiteUrl: text("website_url"),
    address: text("address"),
    city: varchar("city", { length: 120 }),
    state: varchar("state", { length: 120 }),
    country: varchar("country", { length: 2 }),
    timezone: varchar("timezone", { length: 64 }).notNull().default("Europe/London"),
    currency: varchar("currency", { length: 3 }).notNull().default("GBP"),
    primarySportId: uuid("primary_sport_id").references(() => sports.id, {
      onDelete: "set null",
    }),
    clubStatus: clubStatusEnum("club_status").notNull().default("draft"),
    ownerUserId: uuid("owner_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("clubs_status_idx").on(t.clubStatus),
    index("clubs_owner_idx").on(t.ownerUserId),
  ],
);

export type Club = typeof clubs.$inferSelect;
export type NewClub = typeof clubs.$inferInsert;
