import {
  date,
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
  injurySeverityEnum,
  injuryStatusEnum,
  rsvpStatusEnum,
} from "./enums.js";
import { clubs } from "./clubs.js";
import { competitions, fixtures } from "./competitions.js";
import { teams } from "./teams.js";
import { users } from "./users.js";

/**
 * Player performance figures. One row per player per fixture (fixtureId set)
 * or a season-aggregate row (fixtureId null). Sport-specific numbers live in
 * `metrics` JSONB so new sports need no schema change; `appearances` and
 * `minutesPlayed` stay typed because every flow filters on them.
 * Medical detail NEVER lives here — see player_injury_records.
 */
export const playerPerformanceStats = pgTable(
  "player_performance_stats",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clubId: uuid("club_id")
      .notNull()
      .references(() => clubs.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    teamId: uuid("team_id").references(() => teams.id, { onDelete: "set null" }),
    fixtureId: uuid("fixture_id").references(() => fixtures.id, {
      onDelete: "cascade",
    }),
    appearances: integer("appearances").notNull().default(0),
    minutesPlayed: integer("minutes_played"),
    metrics: jsonb("metrics").$type<Record<string, number | string>>().default({}),
    notes: text("notes"),
    recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("player_perf_club_idx").on(t.clubId),
    index("player_perf_user_idx").on(t.userId),
    index("player_perf_fixture_idx").on(t.fixtureId),
    uniqueIndex("player_perf_user_fixture_unique").on(t.userId, t.fixtureId),
  ],
);

/**
 * Fixture RSVP — the player's availability response to a match. One row per
 * player per fixture; the player may change their response until kick-off
 * (upsert on (fixture_id, user_id)).
 */
export const fixtureRsvps = pgTable(
  "fixture_rsvps",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clubId: uuid("club_id")
      .notNull()
      .references(() => clubs.id, { onDelete: "cascade" }),
    fixtureId: uuid("fixture_id")
      .notNull()
      .references(() => fixtures.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    rsvpStatus: rsvpStatusEnum("rsvp_status").notNull().default("pending"),
    note: text("note"),
    respondedAt: timestamp("responded_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("fixture_rsvps_club_idx").on(t.clubId),
    index("fixture_rsvps_fixture_idx").on(t.fixtureId),
    uniqueIndex("fixture_rsvps_fixture_user_unique").on(t.fixtureId, t.userId),
  ],
);

/**
 * Injury records. STRICTER ACCESS than other player data: only the player
 * themselves and club staff with explicit medical/staff permissions may read
 * a row. Player Portal surfaces show at most the player's OWN status label,
 * never diagnosis detail, and never anything to another player.
 */
export const playerInjuryRecords = pgTable(
  "player_injury_records",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clubId: uuid("club_id")
      .notNull()
      .references(() => clubs.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    teamId: uuid("team_id").references(() => teams.id, { onDelete: "set null" }),
    injuryType: varchar("injury_type", { length: 200 }).notNull(),
    severity: injurySeverityEnum("severity").notNull().default("minor"),
    status: injuryStatusEnum("status").notNull().default("active"),
    onsetDate: date("onset_date"),
    expectedReturnDate: date("expected_return_date"),
    clearedAt: timestamp("cleared_at", { withTimezone: true }),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("injury_records_club_idx").on(t.clubId),
    index("injury_records_user_idx").on(t.userId),
    index("injury_records_status_idx").on(t.status),
  ],
);

/**
 * Competition standings. Stored, not derived: leagues may adjust points
 * ( sanctions, forfeits ) and different sports score differently, so the
 * club/league writes the row after each round. One row per team per
 * competition.
 */
export const competitionStandings = pgTable(
  "competition_standings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clubId: uuid("club_id")
      .notNull()
      .references(() => clubs.id, { onDelete: "cascade" }),
    competitionId: uuid("competition_id")
      .notNull()
      .references(() => competitions.id, { onDelete: "cascade" }),
    teamId: uuid("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    played: integer("played").notNull().default(0),
    won: integer("won").notNull().default(0),
    drawn: integer("drawn").notNull().default(0),
    lost: integer("lost").notNull().default(0),
    scoredFor: integer("scored_for").notNull().default(0),
    scoredAgainst: integer("scored_against").notNull().default(0),
    points: integer("points").notNull().default(0),
    position: integer("position"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("standings_club_idx").on(t.clubId),
    index("standings_competition_idx").on(t.competitionId),
    uniqueIndex("standings_competition_team_unique").on(t.competitionId, t.teamId),
  ],
);

/** A squad's ordered selection and the last version released to its players. */
export const fixtureLineups = pgTable(
  "fixture_lineups",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clubId: uuid("club_id").notNull().references(() => clubs.id, { onDelete: "cascade" }),
    fixtureId: uuid("fixture_id").notNull().references(() => fixtures.id, { onDelete: "cascade" }),
    teamId: uuid("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
    draftPlayerIds: jsonb("draft_player_ids").$type<string[]>().notNull().default([]),
    publishedPlayerIds: jsonb("published_player_ids").$type<string[]>(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    publishedAt: timestamp("published_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("fixture_lineups_fixture_team_unique").on(t.fixtureId, t.teamId)],
);
