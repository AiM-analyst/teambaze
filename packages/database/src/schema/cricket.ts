import { index, jsonb, pgTable, timestamp, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";
import type { CricketScorecard } from "../cricket-scorecard-content.js";
import { clubs } from "./clubs.js";
import { fixtures } from "./competitions.js";

export const cricketScorecards = pgTable("cricket_scorecards", {
  fixtureId: uuid("fixture_id").primaryKey().references(() => fixtures.id, { onDelete: "cascade" }),
  clubId: uuid("club_id").notNull().references(() => clubs.id, { onDelete: "cascade" }),
  draft: jsonb("draft").$type<CricketScorecard>().notNull(),
  published: jsonb("published").$type<CricketScorecard>(),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  playCricketMatchId: varchar("play_cricket_match_id", { length: 15 }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("cricket_scorecards_club_idx").on(table.clubId),
  uniqueIndex("cricket_scorecards_club_provider_match_unique").on(table.clubId, table.playCricketMatchId),
]);
