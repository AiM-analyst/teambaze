import { jsonb, index, pgTable, text, timestamp, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";
import { clubs } from "./clubs.js";
import { users } from "./users.js";

/** Per-club third-party credentials, always sealed before persistence. */
export const clubIntegrations = pgTable(
  "club_integrations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clubId: uuid("club_id").notNull().references(() => clubs.id, { onDelete: "cascade" }),
    provider: varchar("provider", { length: 64 }).notNull(),
    secretSealed: text("secret_sealed"),
    config: jsonb("config").$type<Record<string, string>>().default({}).notNull(),
    status: varchar("status", { length: 32 }).notNull().default("connected"),
    lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }),
    connectedBy: uuid("connected_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("club_integrations_club_provider_unique").on(t.clubId, t.provider),
    index("club_integrations_club_idx").on(t.clubId),
  ],
);

export type ClubIntegration = typeof clubIntegrations.$inferSelect;
