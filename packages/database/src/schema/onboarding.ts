import { jsonb, pgTable, timestamp, uuid, varchar } from "drizzle-orm/pg-core";
import { users } from "./users.js";

/** Pre-club onboarding progress. A row is replaced by club.onboardingDraft at creation. */
export const onboardingDrafts = pgTable("onboarding_drafts", {
  userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  organisationType: varchar("organisation_type", { length: 32 }),
  data: jsonb("data").$type<Record<string, unknown>>().default({}).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type OnboardingDraft = typeof onboardingDrafts.$inferSelect;
