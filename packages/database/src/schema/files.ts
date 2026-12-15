import {
  bigint,
  customType,
  index,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { mediaVisibilityEnum } from "./enums.js";
import { clubs } from "./clubs.js";
import { users } from "./users.js";

/**
 * Media registry. Binary payloads for Neon-backed uploads live separately
 * so library reads never load image bytes.
 * Access is enforced at the app layer via club_id + visibility.
 */

export const mediaAssets = pgTable(
  "media_assets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clubId: uuid("club_id").references(() => clubs.id, { onDelete: "cascade" }),
    uploadedBy: uuid("uploaded_by").references(() => users.id, {
      onDelete: "set null",
    }),
    storageProvider: varchar("storage_provider", { length: 32 }).notNull().default("r2"),
    objectKey: text("object_key").notNull(),
    fileName: varchar("file_name", { length: 255 }).notNull(),
    mimeType: varchar("mime_type", { length: 128 }),
    fileSize: bigint("file_size", { mode: "number" }),
    visibility: mediaVisibilityEnum("visibility").notNull().default("club"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("media_assets_club_idx").on(t.clubId),
    index("media_assets_uploaded_by_idx").on(t.uploadedBy),
  ],
);

export type MediaAsset = typeof mediaAssets.$inferSelect;


const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });

export const mediaPayloads = pgTable("media_payloads", {
  assetId: uuid("asset_id").primaryKey().references(() => mediaAssets.id, { onDelete: "cascade" }),
  bytes: bytea("bytes").notNull(),
});
