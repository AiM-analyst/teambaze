import { boolean, pgTable, text, timestamp, uuid, varchar } from "drizzle-orm/pg-core";

/** Sport catalogue. Cricket first; never hardcode cricket-only structures. */
export const sports = pgTable("sports", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: varchar("name", { length: 100 }).notNull().unique(),
  slug: varchar("slug", { length: 100 }).notNull().unique(),
  description: text("description"),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Sport = typeof sports.$inferSelect;
