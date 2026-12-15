import {
  boolean,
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
  domainVerificationStatusEnum,
  websitePublicationStatusEnum,
} from "./enums.js";
import { clubs } from "./clubs.js";
import { users } from "./users.js";

/**
 * Club website builder. Content is structured config (JSONB blocks),
 * never hardcoded pages. Draft vs published states keep unpublished
 * content private. Custom domains resolve to the same app + identity
 * system; a domain NEVER grants authorization by itself.
 */

export const clubWebsites = pgTable(
  "club_websites",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clubId: uuid("club_id")
      .notNull()
      .references(() => clubs.id, { onDelete: "cascade" }),
    subdomain: varchar("subdomain", { length: 100 }),
    publicationStatus: websitePublicationStatusEnum("publication_status")
      .notNull()
      .default("draft"),
    themeConfig: jsonb("theme_config").$type<Record<string, unknown>>().default({}),
    seoDefaults: jsonb("seo_defaults").$type<Record<string, unknown>>().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("club_websites_club_unique").on(t.clubId)],
);

export const websiteThemes = pgTable("website_themes", {
  id: uuid("id").primaryKey().defaultRandom(),
  key: varchar("key", { length: 64 }).notNull().unique(),
  name: varchar("name", { length: 120 }).notNull(),
  config: jsonb("config").$type<Record<string, unknown>>().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const websitePages = pgTable(
  "website_pages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    websiteId: uuid("website_id")
      .notNull()
      .references(() => clubWebsites.id, { onDelete: "cascade" }),
    slug: varchar("slug", { length: 120 }).notNull(),
    title: varchar("title", { length: 200 }).notNull(),
    published: boolean("published").notNull().default(false),
    /** The page served at the site root. At most one per website. */
    isHome: boolean("is_home").notNull().default(false),
    /** Whether the page appears in the generated site navigation. */
    showInNav: boolean("show_in_nav").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    seoMetadata: jsonb("seo_metadata").$type<Record<string, unknown>>().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("website_pages_website_idx").on(t.websiteId),
    uniqueIndex("website_pages_website_slug_unique").on(t.websiteId, t.slug),
  ],
);

/** Versioned page content: drafts editable, published snapshots immutable. */
export const websitePageVersions = pgTable(
  "website_page_versions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    pageId: uuid("page_id")
      .notNull()
      .references(() => websitePages.id, { onDelete: "cascade" }),
    versionNumber: integer("version_number").notNull(),
    blocks: jsonb("blocks").$type<Record<string, unknown>[]>().default([]),
    isPublishedSnapshot: boolean("is_published_snapshot").notNull().default(false),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("website_page_versions_page_idx").on(t.pageId),
    uniqueIndex("website_page_versions_unique").on(t.pageId, t.versionNumber),
  ],
);

export const websiteNavigation = pgTable(
  "website_navigation",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    websiteId: uuid("website_id")
      .notNull()
      .references(() => clubWebsites.id, { onDelete: "cascade" }),
    label: varchar("label", { length: 120 }).notNull(),
    targetPageId: uuid("target_page_id").references(() => websitePages.id, {
      onDelete: "set null",
    }),
    externalUrl: text("external_url"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("website_navigation_website_idx").on(t.websiteId)],
);

export const websiteDomains = pgTable(
  "website_domains",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    websiteId: uuid("website_id")
      .notNull()
      .references(() => clubWebsites.id, { onDelete: "cascade" }),
    domain: varchar("domain", { length: 255 }).notNull().unique(),
    isPrimary: boolean("is_primary").notNull().default(false),
    verificationStatus: domainVerificationStatusEnum("verification_status")
      .notNull()
      .default("pending"),
    verificationMethod: varchar("verification_method", { length: 64 }),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("website_domains_website_idx").on(t.websiteId),
    index("website_domains_domain_idx").on(t.domain),
  ],
);

export const websitePublications = pgTable(
  "website_publications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    websiteId: uuid("website_id")
      .notNull()
      .references(() => clubWebsites.id, { onDelete: "cascade" }),
    publishedBy: uuid("published_by").references(() => users.id, {
      onDelete: "set null",
    }),
    snapshot: jsonb("snapshot").$type<Record<string, unknown>>().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("website_publications_website_idx").on(t.websiteId)],
);

export type ClubWebsite = typeof clubWebsites.$inferSelect;

/**
 * Messages sent through a public site's contact form.
 *
 * Stored per club so an admin can read them in the dashboard. No email is
 * required to receive one — the same "works without a provider" rule the
 * rest of the app follows.
 */
export const websiteEnquiries = pgTable(
  "website_enquiries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clubId: uuid("club_id")
      .notNull()
      .references(() => clubs.id, { onDelete: "cascade" }),
    websiteId: uuid("website_id")
      .notNull()
      .references(() => clubWebsites.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 200 }).notNull(),
    email: varchar("email", { length: 255 }).notNull(),
    message: text("message").notNull(),
    handledAt: timestamp("handled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("website_enquiries_club_idx").on(t.clubId),
    index("website_enquiries_created_idx").on(t.createdAt),
  ],
);

export type WebsiteEnquiry = typeof websiteEnquiries.$inferSelect;

export interface WebsiteArticleContent {
  title: string;
  summary: string;
  body: string;
}

/** Articles have a stable address and a separate published copy of their content. */
export const websiteArticles = pgTable(
  "website_articles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    websiteId: uuid("website_id").notNull().references(() => clubWebsites.id, { onDelete: "cascade" }),
    slug: varchar("slug", { length: 120 }).notNull(),
    title: varchar("title", { length: 200 }).notNull(),
    summary: varchar("summary", { length: 400 }).notNull().default(""),
    body: text("body").notNull().default(""),
    publishedContent: jsonb("published_content").$type<WebsiteArticleContent>(),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("website_articles_website_slug_unique").on(t.websiteId, t.slug),
    index("website_articles_publication_idx").on(t.websiteId, t.publishedAt),
  ],
);
