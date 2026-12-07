/**
 * Club website management.
 *
 * Content is structured blocks stored in versioned rows — never raw HTML
 * from the client. Drafts are editable; publishing writes an immutable
 * snapshot so a published page can always be reproduced. The public render
 * path reads ONLY published snapshots, so unpublished content can never leak.
 */
import { and, asc, desc, eq, sql } from "drizzle-orm";
import {
  clubWebsites,
  websitePageVersions,
  websitePages,
  websitePublications,
} from "./schema/index.js";
import type { Db } from "./client.js";
import { writeAuditLog } from "./audit.js";
import { normaliseBlocks, slugifyPage, type ContentBlock } from "./website-blocks.js";

export { BLOCK_KINDS, normaliseBlocks, slugifyPage } from "./website-blocks.js";
export type { BlockKind, ContentBlock } from "./website-blocks.js";

export const WEBSITE_PUBLICATION_VALUES = ["draft", "published", "unpublished"] as const;
export type WebsitePublicationValue = (typeof WEBSITE_PUBLICATION_VALUES)[number];

export interface WebsitePageSummary {
  id: string;
  slug: string;
  title: string;
  published: boolean;
  sortOrder: number;
  blocks: ContentBlock[];
}

export interface WebsiteState {
  websiteId: string;
  subdomain: string | null;
  publicationStatus: WebsitePublicationValue;
  pages: WebsitePageSummary[];
}

/** Get (or lazily create) the club's website row. */
export async function getOrCreateClubWebsite(
  db: Db,
  clubId: string,
): Promise<{ id: string; subdomain: string | null; publicationStatus: WebsitePublicationValue }> {
  const [existing] = await db
    .select({
      id: clubWebsites.id,
      subdomain: clubWebsites.subdomain,
      publicationStatus: clubWebsites.publicationStatus,
    })
    .from(clubWebsites)
    .where(eq(clubWebsites.clubId, clubId))
    .limit(1);
  if (existing) {
    return { ...existing, publicationStatus: existing.publicationStatus as WebsitePublicationValue };
  }
  const [created] = await db
    .insert(clubWebsites)
    .values({ clubId, publicationStatus: "draft", themeConfig: {}, seoDefaults: {} })
    .onConflictDoNothing({ target: clubWebsites.clubId })
    .returning({
      id: clubWebsites.id,
      subdomain: clubWebsites.subdomain,
      publicationStatus: clubWebsites.publicationStatus,
    });
  if (created) {
    return { ...created, publicationStatus: created.publicationStatus as WebsitePublicationValue };
  }
  // Lost a race — re-read.
  const [row] = await db
    .select({
      id: clubWebsites.id,
      subdomain: clubWebsites.subdomain,
      publicationStatus: clubWebsites.publicationStatus,
    })
    .from(clubWebsites)
    .where(eq(clubWebsites.clubId, clubId))
    .limit(1);
  return { ...row, publicationStatus: row.publicationStatus as WebsitePublicationValue };
}

/** Latest draft blocks per page, in one query. */
async function latestBlocks(
  db: Db,
  pageIds: string[],
): Promise<Map<string, ContentBlock[]>> {
  const map = new Map<string, ContentBlock[]>();
  if (pageIds.length === 0) return map;
  const rows = await db
    .select({
      pageId: websitePageVersions.pageId,
      blocks: websitePageVersions.blocks,
      versionNumber: websitePageVersions.versionNumber,
    })
    .from(websitePageVersions)
    .where(
      and(
        sql`${websitePageVersions.pageId} IN ${pageIds}`,
        eq(websitePageVersions.isPublishedSnapshot, false),
      ),
    )
    .orderBy(desc(websitePageVersions.versionNumber));
  for (const row of rows) {
    if (!map.has(row.pageId)) map.set(row.pageId, normaliseBlocks(row.blocks));
  }
  return map;
}

export async function getWebsiteState(db: Db, clubId: string): Promise<WebsiteState> {
  const site = await getOrCreateClubWebsite(db, clubId);
  const pages = await db
    .select({
      id: websitePages.id,
      slug: websitePages.slug,
      title: websitePages.title,
      published: websitePages.published,
      sortOrder: websitePages.sortOrder,
    })
    .from(websitePages)
    .where(eq(websitePages.websiteId, site.id))
    .orderBy(asc(websitePages.sortOrder), asc(websitePages.title));

  const blocks = await latestBlocks(db, pages.map((page) => page.id));
  return {
    websiteId: site.id,
    subdomain: site.subdomain,
    publicationStatus: site.publicationStatus,
    pages: pages.map((page) => ({ ...page, blocks: blocks.get(page.id) ?? [] })),
  };
}

export type WebsiteWriteResult =
  | { ok: true; pageId: string }
  | { ok: false; code: "not_found" | "duplicate_slug" | "invalid_slug" };

export async function createWebsitePage(
  db: Db,
  opts: { clubId: string; actorUserId: string; title: string; slug?: string },
): Promise<WebsiteWriteResult> {
  const slug = slugifyPage(opts.slug || opts.title);
  if (slug.length < 2) return { ok: false, code: "invalid_slug" };
  const site = await getOrCreateClubWebsite(db, opts.clubId);

  const [clash] = await db
    .select({ id: websitePages.id })
    .from(websitePages)
    .where(and(eq(websitePages.websiteId, site.id), eq(websitePages.slug, slug)))
    .limit(1);
  if (clash) return { ok: false, code: "duplicate_slug" };

  return db.transaction(async (tx) => {
    const [maxOrder] = await tx
      .select({ max: sql<number>`coalesce(max(${websitePages.sortOrder}), 0)` })
      .from(websitePages)
      .where(eq(websitePages.websiteId, site.id));
    const [page] = await tx
      .insert(websitePages)
      .values({
        websiteId: site.id,
        slug,
        title: opts.title,
        published: false,
        sortOrder: Number(maxOrder?.max ?? 0) + 1,
        updatedAt: new Date(),
      })
      .returning({ id: websitePages.id });
    await tx.insert(websitePageVersions).values({
      pageId: page.id,
      versionNumber: 1,
      blocks: [],
      isPublishedSnapshot: false,
      createdBy: opts.actorUserId,
    });
    await writeAuditLog(tx, {
      actorUserId: opts.actorUserId,
      clubId: opts.clubId,
      action: "website.page_created",
      resourceType: "website_page",
      resourceId: page.id,
      newValues: { title: opts.title, slug },
    });
    return { ok: true, pageId: page.id } as const;
  });
}

/** Save a new draft version of a page's blocks. */
export async function saveWebsitePageDraft(
  db: Db,
  opts: { clubId: string; pageId: string; actorUserId: string; title?: string; blocks: unknown },
): Promise<WebsiteWriteResult> {
  const site = await getOrCreateClubWebsite(db, opts.clubId);
  const [page] = await db
    .select({ id: websitePages.id })
    .from(websitePages)
    .where(and(eq(websitePages.id, opts.pageId), eq(websitePages.websiteId, site.id)))
    .limit(1);
  if (!page) return { ok: false, code: "not_found" };

  const blocks = normaliseBlocks(opts.blocks);
  return db.transaction(async (tx) => {
    const [latest] = await tx
      .select({ versionNumber: websitePageVersions.versionNumber })
      .from(websitePageVersions)
      .where(eq(websitePageVersions.pageId, opts.pageId))
      .orderBy(desc(websitePageVersions.versionNumber))
      .limit(1);
    await tx.insert(websitePageVersions).values({
      pageId: opts.pageId,
      versionNumber: Number(latest?.versionNumber ?? 0) + 1,
      blocks: blocks as unknown as Record<string, unknown>[],
      isPublishedSnapshot: false,
      createdBy: opts.actorUserId,
    });
    const values: Record<string, unknown> = { updatedAt: new Date() };
    if (opts.title !== undefined) values.title = opts.title;
    await tx.update(websitePages).set(values).where(eq(websitePages.id, opts.pageId));
    await writeAuditLog(tx, {
      actorUserId: opts.actorUserId,
      clubId: opts.clubId,
      action: "website.page_draft_saved",
      resourceType: "website_page",
      resourceId: opts.pageId,
      newValues: { blockCount: blocks.length },
    });
    return { ok: true, pageId: opts.pageId } as const;
  });
}

/**
 * Publish or unpublish a page. Publishing copies the current draft into an
 * immutable snapshot — the public renderer reads that snapshot only.
 */
export async function setWebsitePagePublished(
  db: Db,
  opts: { clubId: string; pageId: string; actorUserId: string; published: boolean },
): Promise<WebsiteWriteResult> {
  const site = await getOrCreateClubWebsite(db, opts.clubId);
  const [page] = await db
    .select({ id: websitePages.id })
    .from(websitePages)
    .where(and(eq(websitePages.id, opts.pageId), eq(websitePages.websiteId, site.id)))
    .limit(1);
  if (!page) return { ok: false, code: "not_found" };

  return db.transaction(async (tx) => {
    if (opts.published) {
      const [draft] = await tx
        .select({ blocks: websitePageVersions.blocks })
        .from(websitePageVersions)
        .where(
          and(
            eq(websitePageVersions.pageId, opts.pageId),
            eq(websitePageVersions.isPublishedSnapshot, false),
          ),
        )
        .orderBy(desc(websitePageVersions.versionNumber))
        .limit(1);
      const [latest] = await tx
        .select({ versionNumber: websitePageVersions.versionNumber })
        .from(websitePageVersions)
        .where(eq(websitePageVersions.pageId, opts.pageId))
        .orderBy(desc(websitePageVersions.versionNumber))
        .limit(1);
      await tx.insert(websitePageVersions).values({
        pageId: opts.pageId,
        versionNumber: Number(latest?.versionNumber ?? 0) + 1,
        blocks: (draft?.blocks ?? []) as Record<string, unknown>[],
        isPublishedSnapshot: true,
        createdBy: opts.actorUserId,
      });
    }
    await tx
      .update(websitePages)
      .set({ published: opts.published, updatedAt: new Date() })
      .where(eq(websitePages.id, opts.pageId));
    await writeAuditLog(tx, {
      actorUserId: opts.actorUserId,
      clubId: opts.clubId,
      action: opts.published ? "website.page_published" : "website.page_unpublished",
      resourceType: "website_page",
      resourceId: opts.pageId,
    });
    return { ok: true, pageId: opts.pageId } as const;
  });
}

/** Publish the whole site: every page must be published, then a snapshot is taken. */
export async function publishClubWebsite(
  db: Db,
  opts: { clubId: string; actorUserId: string },
): Promise<{ ok: true } | { ok: false; code: "no_pages" | "unpublished_pages"; pages: string[] }> {
  const site = await getOrCreateClubWebsite(db, opts.clubId);
  const pages = await db
    .select({ id: websitePages.id, title: websitePages.title, published: websitePages.published })
    .from(websitePages)
    .where(eq(websitePages.websiteId, site.id));
  if (pages.length === 0) return { ok: false, code: "no_pages", pages: [] };
  const drafts = pages.filter((page) => !page.published).map((page) => page.title);
  if (drafts.length > 0) return { ok: false, code: "unpublished_pages", pages: drafts };

  return db.transaction(async (tx) => {
    await tx
      .update(clubWebsites)
      .set({ publicationStatus: "published", updatedAt: new Date() })
      .where(eq(clubWebsites.id, site.id));
    await tx.insert(websitePublications).values({
      websiteId: site.id,
      publishedBy: opts.actorUserId,
      snapshot: { pageIds: pages.map((page) => page.id), publishedAt: new Date().toISOString() },
    });
    await writeAuditLog(tx, {
      actorUserId: opts.actorUserId,
      clubId: opts.clubId,
      action: "website.published",
      resourceType: "club_website",
      resourceId: site.id,
      newValues: { pageCount: pages.length },
    });
    return { ok: true } as const;
  });
}

export interface PublicPage {
  slug: string;
  title: string;
  blocks: ContentBlock[];
}

export interface PublicSite {
  clubName: string;
  clubSlug: string;
  logoUrl: string | null;
  primaryColour: string | null;
  pages: PublicPage[];
}

/**
 * Public render data. Returns null unless the site is published AND the page
 * is published — an unpublished draft is indistinguishable from a missing
 * page to an anonymous visitor.
 */
export async function getPublicSite(
  db: Db,
  clubSlug: string,
): Promise<PublicSite | null> {
  const rows = await db.execute(sql`
    SELECT c.name AS club_name, c.slug AS club_slug, c.logo_url, c.primary_colour,
           w.id AS website_id, w.publication_status
    FROM clubs c
    JOIN club_websites w ON w.club_id = c.id
    WHERE lower(c.slug) = ${clubSlug.trim().toLowerCase()}
      AND w.publication_status = 'published'
    LIMIT 1
  `);
  const site = (rows as unknown as Array<{
    club_name: string;
    club_slug: string;
    logo_url: string | null;
    primary_colour: string | null;
    website_id: string;
  }>)[0];
  if (!site) return null;

  const pages = await db
    .select({ id: websitePages.id, slug: websitePages.slug, title: websitePages.title })
    .from(websitePages)
    .where(and(eq(websitePages.websiteId, site.website_id), eq(websitePages.published, true)))
    .orderBy(asc(websitePages.sortOrder), asc(websitePages.title));

  const snapshots = new Map<string, ContentBlock[]>();
  if (pages.length) {
    const versionRows = await db
      .select({
        pageId: websitePageVersions.pageId,
        blocks: websitePageVersions.blocks,
        versionNumber: websitePageVersions.versionNumber,
      })
      .from(websitePageVersions)
      .where(
        and(
          sql`${websitePageVersions.pageId} IN ${pages.map((page) => page.id)}`,
          eq(websitePageVersions.isPublishedSnapshot, true),
        ),
      )
      .orderBy(desc(websitePageVersions.versionNumber));
    for (const row of versionRows) {
      if (!snapshots.has(row.pageId)) snapshots.set(row.pageId, normaliseBlocks(row.blocks));
    }
  }

  return {
    clubName: site.club_name,
    clubSlug: site.club_slug,
    logoUrl: site.logo_url,
    primaryColour: site.primary_colour,
    pages: pages.map((page) => ({
      slug: page.slug,
      title: page.title,
      blocks: snapshots.get(page.id) ?? [],
    })),
  };
}
