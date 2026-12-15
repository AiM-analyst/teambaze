import {
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import {
  competitionStatusEnum,
  fixtureStatusEnum,
  seasonStatusEnum,
  venueStatusEnum,
} from "./enums.js";
import { clubs } from "./clubs.js";
import { sports } from "./sports.js";
import { teams } from "./teams.js";

/** Seasons group fixtures/training per club; history preserved. */
export const seasons = pgTable(
  "seasons",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clubId: uuid("club_id")
      .notNull()
      .references(() => clubs.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 200 }).notNull(),
    startDate: timestamp("start_date", { withTimezone: true }),
    endDate: timestamp("end_date", { withTimezone: true }),
    status: seasonStatusEnum("status").notNull().default("upcoming"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("seasons_club_id_idx").on(t.clubId),
    uniqueIndex("seasons_club_name_unique").on(t.clubId, t.name),
  ],
);

export const venues = pgTable(
  "venues",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clubId: uuid("club_id")
      .notNull()
      .references(() => clubs.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 200 }).notNull(),
    address: text("address"),
    capacity: integer("capacity"),
    facilities: jsonb("facilities").$type<string[]>().default([]),
    status: venueStatusEnum("status").notNull().default("active"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("venues_club_id_idx").on(t.clubId)],
);

export const fixtures = pgTable(
  "fixtures",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clubId: uuid("club_id")
      .notNull()
      .references(() => clubs.id, { onDelete: "cascade" }),
    sportId: uuid("sport_id").references(() => sports.id, { onDelete: "set null" }),
    seasonId: uuid("season_id").references(() => seasons.id, { onDelete: "set null" }),
    homeTeamId: uuid("home_team_id").references(() => teams.id, { onDelete: "set null" }),
    awayTeamId: uuid("away_team_id").references(() => teams.id, { onDelete: "set null" }),
    opponentName: varchar("opponent_name", { length: 200 }),
    venueId: uuid("venue_id").references(() => venues.id, { onDelete: "set null" }),
    scheduledAt: timestamp("scheduled_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    fixtureStatus: fixtureStatusEnum("fixture_status").notNull().default("scheduled"),
    homeScore: varchar("home_score", { length: 32 }),
    awayScore: varchar("away_score", { length: 32 }),
    resultSummary: text("result_summary"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("fixtures_club_id_idx").on(t.clubId),
    index("fixtures_season_id_idx").on(t.seasonId),
    index("fixtures_scheduled_at_idx").on(t.scheduledAt),
    index("fixtures_home_team_idx").on(t.homeTeamId),
    index("fixtures_away_team_idx").on(t.awayTeamId),
  ],
);

/**
 * Competitions / tournaments. Scoring and standings are stored as JSONB
 * so different sports can use different models without schema changes.
 */
export const competitions = pgTable(
  "competitions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clubId: uuid("club_id")
      .notNull()
      .references(() => clubs.id, { onDelete: "cascade" }),
    seasonId: uuid("season_id").references(() => seasons.id, { onDelete: "set null" }),
    sportId: uuid("sport_id").references(() => sports.id, { onDelete: "set null" }),
    name: varchar("name", { length: 200 }).notNull(),
    format: varchar("format", { length: 64 }),
    status: competitionStatusEnum("status").notNull().default("draft"),
    config: jsonb("config").$type<Record<string, unknown>>().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("competitions_club_id_idx").on(t.clubId)],
);

export const competitionEntries = pgTable(
  "competition_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    competitionId: uuid("competition_id")
      .notNull()
      .references(() => competitions.id, { onDelete: "cascade" }),
    teamId: uuid("team_id").references(() => teams.id, { onDelete: "set null" }),
    seed: integer("seed"),
    standings: jsonb("standings").$type<Record<string, unknown>>().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("competition_entries_competition_idx").on(t.competitionId),
    uniqueIndex("competition_entries_unique").on(t.competitionId, t.teamId),
  ],
);

export const competitionStages = pgTable(
  "competition_stages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    competitionId: uuid("competition_id")
      .notNull()
      .references(() => competitions.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 200 }).notNull(),
    stageOrder: integer("stage_order").notNull().default(0),
    config: jsonb("config").$type<Record<string, unknown>>().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("competition_stages_competition_idx").on(t.competitionId)],
);

export type Fixture = typeof fixtures.$inferSelect;
export type Season = typeof seasons.$inferSelect;
