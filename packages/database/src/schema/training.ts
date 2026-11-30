import {
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { attendanceStatusEnum, trainingSessionStatusEnum } from "./enums.js";
import { clubs } from "./clubs.js";
import { teams } from "./teams.js";
import { users } from "./users.js";
import { venues } from "./competitions.js";

export const trainingSessions = pgTable(
  "training_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clubId: uuid("club_id")
      .notNull()
      .references(() => clubs.id, { onDelete: "cascade" }),
    teamId: uuid("team_id").references(() => teams.id, { onDelete: "set null" }),
    coachUserId: uuid("coach_user_id").references(() => users.id, { onDelete: "set null" }),
    venueId: uuid("venue_id").references(() => venues.id, { onDelete: "set null" }),
    title: varchar("title", { length: 200 }).notNull(),
    description: text("description"),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    sessionStatus: trainingSessionStatusEnum("session_status").notNull().default("scheduled"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("training_sessions_club_idx").on(t.clubId),
    index("training_sessions_team_idx").on(t.teamId),
    index("training_sessions_starts_at_idx").on(t.startsAt),
  ],
);

/** One row per user per session; history preserved, duplicates prevented. */
export const attendanceRecords = pgTable(
  "attendance_records",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clubId: uuid("club_id")
      .notNull()
      .references(() => clubs.id, { onDelete: "cascade" }),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => trainingSessions.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    attendanceStatus: attendanceStatusEnum("attendance_status").notNull(),
    markedBy: uuid("marked_by").references(() => users.id, { onDelete: "set null" }),
    markedAt: timestamp("marked_at", { withTimezone: true }).notNull().defaultNow(),
    notes: text("notes"),
  },
  (t) => [
    index("attendance_records_session_idx").on(t.sessionId),
    index("attendance_records_user_idx").on(t.userId),
    uniqueIndex("attendance_records_unique").on(t.sessionId, t.userId),
  ],
);
