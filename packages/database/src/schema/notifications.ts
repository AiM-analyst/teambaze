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
  emailDeliveryStatusEnum,
  notificationChannelEnum,
  notificationStatusEnum,
} from "./enums.js";
import { clubs } from "./clubs.js";
import { users } from "./users.js";

/**
 * Notifications + Resend email tracking. The database records delivery
 * state and failures; actual sending happens via the Resend integration
 * (server-side only). No API keys or secrets are stored here.
 */

export const notificationEvents = pgTable("notification_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  key: varchar("key", { length: 100 }).notNull().unique(),
  description: text("description"),
});

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    clubId: uuid("club_id").references(() => clubs.id, { onDelete: "cascade" }),
    eventKey: varchar("event_key", { length: 100 }),
    channel: notificationChannelEnum("channel").notNull().default("in_app"),
    subject: varchar("subject", { length: 255 }),
    body: text("body"),
    status: notificationStatusEnum("status").notNull().default("queued"),
    retryCount: integer("retry_count").notNull().default(0),
    context: jsonb("context").$type<Record<string, unknown>>().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("notifications_user_idx").on(t.userId),
    index("notifications_club_idx").on(t.clubId),
    index("notifications_status_idx").on(t.status),
  ],
);

export const notificationPreferences = pgTable(
  "notification_preferences",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    clubId: uuid("club_id").references(() => clubs.id, { onDelete: "cascade" }),
    eventKey: varchar("event_key", { length: 100 }).notNull(),
    emailEnabled: text("email_enabled").notNull().default("true"),
    inAppEnabled: text("in_app_enabled").notNull().default("true"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("notification_preferences_unique").on(t.userId, t.clubId, t.eventKey),
  ],
);

export const emailDeliveryLogs = pgTable(
  "email_delivery_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    notificationId: uuid("notification_id").references(() => notifications.id, {
      onDelete: "set null",
    }),
    recipientEmail: varchar("recipient_email", { length: 255 }).notNull(),
    providerMessageId: varchar("provider_message_id", { length: 255 }),
    status: emailDeliveryStatusEnum("status").notNull().default("queued"),
    retryCount: integer("retry_count").notNull().default(0),
    lastError: text("last_error"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("email_delivery_logs_notification_idx").on(t.notificationId),
    index("email_delivery_logs_status_idx").on(t.status),
  ],
);

export type Notification = typeof notifications.$inferSelect;
