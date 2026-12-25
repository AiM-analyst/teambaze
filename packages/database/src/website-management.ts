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
  clubs,
  websiteEnquiries,
  websitePageVersions,
  websitePages,
  websitePublications,
} from "./schema/index.js";
import type { Db } from "./client.js";
import { writeAuditLog } from "./audit.js";
import { WEBSITE_TEMPLATES } from "./website-templates.js";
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
  isHome: boolean;
  showInNav: boolean;
  sortOrder: number;
  blocks: ContentBlock[];
}

export interface WebsiteTheme {
  primaryColour?: string;
  secondaryColour?: string;
  accentColour?: string;
  headerStyle?: "classic" | "compact" | "minimal";
  headerAlignment?: "left" | "center" | "right";
  headerBackgroundColour?: string;
  headerTextColour?: string;
  headerTitle?: string;
  headerTagline?: string;
  headerShowUtility?: boolean;
  headerShowNavigation?: boolean;
  headerShowJoin?: boolean;
  headerLogoShape?: "square" | "rounded" | "circle";
  headerLinks?: WebsiteHeaderLink[];
  headerSponsors?: WebsiteSponsor[];
  footerAffiliations?: WebsiteAffiliation[];
  leagueBanner?: WebsiteLeagueBanner | null;
  homepageTemplate?: "editorial" | "classic";
  homepageModules?: WebsiteHomepageModules;
  fontFamily?: string;
  layoutWidth?: "narrow" | "standard" | "wide";
  showPoweredBy?: boolean;
}

export interface WebsiteHomepageModules {
  featuredContent: boolean;
  mainContent: boolean;
  matches: boolean;
  leagueTable: boolean;
  events: boolean;
  photos: boolean;
  videos: boolean;
}

export interface WebsiteHeaderLink {
  label: string;
  url: string;
  newWindow?: boolean;
}

export interface WebsiteSponsor {
  name: string;
  type?: string;
  description?: string;
  url?: string;
  imageUrl?: string;
  active?: boolean;
}

export interface WebsiteAffiliation {
  name: string;
  imageUrl?: string;
  url?: string;
}

export interface WebsiteLeagueBanner {
  name: string;
  imageUrl: string;
  url?: string;
}

export interface WebsiteState {
  websiteId: string;
  subdomain: string | null;
  publicationStatus: WebsitePublicationValue;
  logoUrl: string | null;
  theme: WebsiteTheme;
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

/** Coerce stored theme JSON into the shape the renderer understands. */
export function normaliseTheme(input: unknown): WebsiteTheme {
  const raw = (input ?? {}) as Record<string, unknown>;
  const colour = (value: unknown): string | undefined => {
    if (typeof value !== "string") return undefined;
    const trimmed = value.trim();
    return /^#[0-9a-fA-F]{3,8}$/.test(trimmed) ? trimmed : undefined;
  };
  const font = typeof raw.fontFamily === "string" ? raw.fontFamily.trim().slice(0, 80) : undefined;
  const text = (value: unknown, max: number): string | undefined =>
    typeof value === "string" && value.trim() ? value.trim().slice(0, max) : undefined;
  const url = (value: unknown): string | undefined => {
    if (typeof value !== "string") return undefined;
    const trimmed = value.trim();
    if (!trimmed || trimmed.length > 800) return undefined;
    return /^(https?:\/\/|\/|#)/i.test(trimmed) ? trimmed : undefined;
  };
  const headerLinks = Array.isArray(raw.headerLinks)
    ? raw.headerLinks.slice(0, 4).map((value): WebsiteHeaderLink | null => {
      const item = (value ?? {}) as Record<string, unknown>;
      const label = text(item.label, 80);
      const href = url(item.url);
      return label && href ? { label, url: href, newWindow: item.newWindow === true } : null;
    }).filter((value): value is WebsiteHeaderLink => Boolean(value))
    : [];
  const headerSponsors = Array.isArray(raw.headerSponsors)
    ? raw.headerSponsors.slice(0, 4).map((value): WebsiteSponsor | null => {
      const item = (value ?? {}) as Record<string, unknown>;
      const name = text(item.name, 100);
      if (!name) return null;
      return {
        name,
        type: text(item.type, 80),
        description: text(item.description, 500),
        url: url(item.url),
        imageUrl: url(item.imageUrl),
        active: item.active !== false,
      };
    }).filter((value): value is WebsiteSponsor => Boolean(value))
    : [];
  const footerAffiliations = Array.isArray(raw.footerAffiliations)
    ? raw.footerAffiliations.slice(0, 100).map((value): WebsiteAffiliation | null => {
      const item = typeof value === "string" ? { name: value } : (value ?? {}) as Record<string, unknown>;
      const name = text(item.name, 140);
      return name ? { name, imageUrl: url(item.imageUrl), url: url(item.url) } : null;
    }).filter((value): value is WebsiteAffiliation => Boolean(value))
    : [];
  const banner = raw.leagueBanner;
  const leagueBanner = banner && typeof banner === "object"
    ? (() => {
      const item = banner as Record<string, unknown>;
      const name = text(item.name, 140);
      const imageUrl = url(item.imageUrl);
      return name && imageUrl ? { name, imageUrl, url: url(item.url) } : null;
    })()
    : banner === null ? null : undefined;
  const width = raw.layoutWidth;
  const homepageModuleInput = raw.homepageModules && typeof raw.homepageModules === "object"
    ? raw.homepageModules as Record<string, unknown>
    : {};
  const homepageModules: WebsiteHomepageModules = {
    featuredContent: homepageModuleInput.featuredContent !== false,
    mainContent: homepageModuleInput.mainContent !== false,
    matches: homepageModuleInput.matches !== false,
    leagueTable: homepageModuleInput.leagueTable === true,
    events: homepageModuleInput.events !== false,
    photos: homepageModuleInput.photos !== false,
    videos: homepageModuleInput.videos !== false,
  };
  return {
    primaryColour: colour(raw.primaryColour),
    secondaryColour: colour(raw.secondaryColour),
    accentColour: colour(raw.accentColour),
    headerStyle:
      raw.headerStyle === "classic" || raw.headerStyle === "compact" || raw.headerStyle === "minimal"
        ? raw.headerStyle
        : undefined,
    headerAlignment:
      raw.headerAlignment === "left" || raw.headerAlignment === "center" || raw.headerAlignment === "right"
        ? raw.headerAlignment
        : undefined,
    headerBackgroundColour: colour(raw.headerBackgroundColour),
    headerTextColour: colour(raw.headerTextColour),
    headerTitle: text(raw.headerTitle, 120),
    headerTagline: text(raw.headerTagline, 180),
    headerShowUtility: typeof raw.headerShowUtility === "boolean" ? raw.headerShowUtility : true,
    headerShowNavigation: typeof raw.headerShowNavigation === "boolean" ? raw.headerShowNavigation : true,
    headerShowJoin: typeof raw.headerShowJoin === "boolean" ? raw.headerShowJoin : true,
    headerLogoShape:
      raw.headerLogoShape === "square" || raw.headerLogoShape === "rounded" || raw.headerLogoShape === "circle"
        ? raw.headerLogoShape
        : undefined,
    headerLinks,
    headerSponsors,
    footerAffiliations,
    leagueBanner,
    homepageTemplate: raw.homepageTemplate === "classic" ? "classic" : "editorial",
    homepageModules,
    fontFamily: font || undefined,
    layoutWidth:
      width === "narrow" || width === "standard" || width === "wide" ? width : undefined,
    showPoweredBy: raw.showPoweredBy === false ? false : true,
  };
}

export async function getWebsiteState(db: Db, clubId: string): Promise<WebsiteState> {
  const site = await getOrCreateClubWebsite(db, clubId);
  const [club] = await db
    .select({ logoUrl: clubs.logoUrl })
    .from(clubs)
    .where(eq(clubs.id, clubId))
    .limit(1);
  const [siteRow] = await db
    .select({ themeConfig: clubWebsites.themeConfig })
    .from(clubWebsites)
    .where(eq(clubWebsites.id, site.id))
    .limit(1);
  const pages = await db
    .select({
      id: websitePages.id,
      slug: websitePages.slug,
      title: websitePages.title,
      published: websitePages.published,
      isHome: websitePages.isHome,
      showInNav: websitePages.showInNav,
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
    logoUrl: club?.logoUrl ?? null,
    theme: normaliseTheme(siteRow?.themeConfig),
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

  return db.transaction(async (tx) => {
    await tx.select({ id: clubWebsites.id }).from(clubWebsites)
      .where(eq(clubWebsites.id, site.id)).for("update");
    const [clash] = await tx
      .select({ id: websitePages.id })
      .from(websitePages)
      .where(and(eq(websitePages.websiteId, site.id), eq(websitePages.slug, slug)))
      .limit(1);
    if (clash) return { ok: false, code: "duplicate_slug" };

    const [maxOrder] = await tx
      .select({ max: sql<number>`coalesce(max(${websitePages.sortOrder}), 0)` })
      .from(websitePages)
      .where(eq(websitePages.websiteId, site.id));
    const [existingCount] = await tx
      .select({ total: sql<number>`count(*)::int` })
      .from(websitePages)
      .where(eq(websitePages.websiteId, site.id));
    const [page] = await tx
      .insert(websitePages)
      .values({
        websiteId: site.id,
        slug,
        title: opts.title,
        published: false,
        // The first page a club creates becomes the site's home page.
        isHome: Number(existingCount?.total ?? 0) === 0,
        showInNav: true,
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

/** Add missing template pages as drafts in a single transaction. */
export async function applyWebsiteTemplate(
  db: Db,
  opts: { clubId: string; actorUserId: string; templateKey: string },
): Promise<
  | { ok: true; created: number; skipped: number; firstPageId: string | null }
  | { ok: false; code: "invalid_template" }
> {
  const template = WEBSITE_TEMPLATES.find((candidate) => candidate.key === opts.templateKey);
  if (!template) return { ok: false, code: "invalid_template" };
  const site = await getOrCreateClubWebsite(db, opts.clubId);

  return db.transaction(async (tx) => {
    await tx.select({ id: clubWebsites.id }).from(clubWebsites)
      .where(eq(clubWebsites.id, site.id)).for("update");
    const existing = await tx
      .select({ slug: websitePages.slug, sortOrder: websitePages.sortOrder })
      .from(websitePages)
      .where(eq(websitePages.websiteId, site.id));

    const slugs = new Set(existing.map((page) => page.slug));
    // Preserve the club's homepage even if it has a custom slug.
    if (existing.length) slugs.add("home");
    const missing = template.pages.filter((page) => !slugs.has(page.slug));
    const skipped = template.pages.length - missing.length;
    if (!missing.length) return { ok: true, created: 0, skipped, firstPageId: null } as const;

    const lastOrder = Math.max(0, ...existing.map((page) => page.sortOrder));
    const inserted = await tx.insert(websitePages).values(missing.map((page, index) => ({
      websiteId: site.id,
      slug: page.slug,
      title: page.title,
      isHome: existing.length === 0 && index === 0,
      sortOrder: lastOrder + index + 1,
    }))).returning({ id: websitePages.id, slug: websitePages.slug });
    const pages = new Map(missing.map((page) => [page.slug, page]));
    await tx.insert(websitePageVersions).values(inserted.map((page) => ({
      pageId: page.id,
      versionNumber: 1,
      blocks: normaliseBlocks(pages.get(page.slug)?.blocks) as unknown as Record<string, unknown>[],
      createdBy: opts.actorUserId,
    })));
    await writeAuditLog(tx, {
      actorUserId: opts.actorUserId,
      clubId: opts.clubId,
      action: "website.template_applied",
      resourceType: "club_website",
      resourceId: site.id,
      newValues: { templateKey: template.key, pageIds: inserted.map((page) => page.id) },
    });
    const firstPageId = inserted.find((page) => page.slug === missing[0]?.slug)?.id ?? null;
    return { ok: true, created: inserted.length, skipped, firstPageId } as const;
  });
}

/** Save a new draft version of a page's blocks. */
export async function saveWebsitePageDraft(
  db: Db,
  opts: { clubId: string; pageId: string; actorUserId: string; title?: string; blocks: unknown },
): Promise<WebsiteWriteResult> {
  const site = await getOrCreateClubWebsite(db, opts.clubId);

  const blocks = normaliseBlocks(opts.blocks);
  return db.transaction(async (tx) => {
    await tx.select({ id: clubWebsites.id }).from(clubWebsites)
      .where(eq(clubWebsites.id, site.id)).for("update");
    const [page] = await tx
      .select({ id: websitePages.id })
      .from(websitePages)
      .where(and(eq(websitePages.id, opts.pageId), eq(websitePages.websiteId, site.id)))
      .limit(1);
    if (!page) return { ok: false, code: "not_found" } as const;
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

  return db.transaction(async (tx) => {
    await tx.select({ id: clubWebsites.id }).from(clubWebsites)
      .where(eq(clubWebsites.id, site.id)).for("update");
    const [page] = await tx
      .select({ id: websitePages.id })
      .from(websitePages)
      .where(and(eq(websitePages.id, opts.pageId), eq(websitePages.websiteId, site.id)))
      .limit(1);
    if (!page) return { ok: false, code: "not_found" } as const;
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

export type PageSettingsResult =
  | { ok: true; pageId: string }
  | { ok: false; code: "not_found" | "duplicate_slug" | "invalid_slug" };

/**
 * Update page settings: title, address, home flag, nav visibility, order.
 * Setting `isHome` clears the flag on every other page in the same website
 * inside one transaction, so the partial unique index can never be violated.
 */
export async function updateWebsitePageSettings(
  db: Db,
  opts: {
    clubId: string;
    pageId: string;
    actorUserId: string;
    title?: string;
    slug?: string;
    isHome?: boolean;
    showInNav?: boolean;
    sortOrder?: number;
  },
): Promise<PageSettingsResult> {
  const site = await getOrCreateClubWebsite(db, opts.clubId);
  const [page] = await db
    .select({ id: websitePages.id, slug: websitePages.slug, title: websitePages.title })
    .from(websitePages)
    .where(and(eq(websitePages.id, opts.pageId), eq(websitePages.websiteId, site.id)))
    .limit(1);
  if (!page) return { ok: false, code: "not_found" };

  let slug: string | undefined;
  if (opts.slug !== undefined || opts.title !== undefined) {
    const candidate = slugifyPage(opts.slug ?? opts.title ?? page.title);
    if (candidate.length < 2) return { ok: false, code: "invalid_slug" };
    if (candidate !== page.slug) {
      const [clash] = await db
        .select({ id: websitePages.id })
        .from(websitePages)
        .where(and(eq(websitePages.websiteId, site.id), eq(websitePages.slug, candidate)))
        .limit(1);
      if (clash) return { ok: false, code: "duplicate_slug" };
    }
    slug = candidate;
  }

  return db.transaction(async (tx) => {
    if (opts.isHome === true) {
      await tx
        .update(websitePages)
        .set({ isHome: false, updatedAt: new Date() })
        .where(eq(websitePages.websiteId, site.id));
    }
    const values: Record<string, unknown> = { updatedAt: new Date() };
    if (opts.title !== undefined) values.title = opts.title.slice(0, 200);
    if (slug !== undefined) values.slug = slug;
    if (opts.isHome !== undefined) values.isHome = opts.isHome;
    if (opts.showInNav !== undefined) values.showInNav = opts.showInNav;
    if (opts.sortOrder !== undefined) values.sortOrder = Math.max(0, Math.round(opts.sortOrder));
    await tx.update(websitePages).set(values).where(eq(websitePages.id, opts.pageId));
    await writeAuditLog(tx, {
      actorUserId: opts.actorUserId,
      clubId: opts.clubId,
      action: "website.page_settings_updated",
      resourceType: "website_page",
      resourceId: opts.pageId,
      newValues: values as Record<string, unknown>,
    });
    return { ok: true, pageId: opts.pageId } as const;
  });
}

/** Reorder navigation relative to the adjacent page, including legacy sort-order ties. */
export async function moveWebsitePage(
  db: Db,
  opts: { clubId: string; actorUserId: string; pageId: string; move: "up" | "down" },
): Promise<{ ok: true } | { ok: false; code: "not_found" }> {
  const site = await getOrCreateClubWebsite(db, opts.clubId);
  return db.transaction(async (tx) => {
    await tx.select({ id: clubWebsites.id }).from(clubWebsites)
      .where(eq(clubWebsites.id, site.id)).for("update");
    const pages = await tx.select({ id: websitePages.id, sortOrder: websitePages.sortOrder })
      .from(websitePages)
      .where(eq(websitePages.websiteId, site.id))
      .orderBy(asc(websitePages.sortOrder), asc(websitePages.title), asc(websitePages.id));

    const index = pages.findIndex((page) => page.id === opts.pageId);
    if (index < 0) return { ok: false, code: "not_found" } as const;
    const target = index + (opts.move === "up" ? -1 : 1);
    const current = pages[index]!;
    const adjacent = pages[target];
    if (!adjacent) return { ok: true } as const;

    pages[index] = adjacent;
    pages[target] = current;
    const updatedAt = new Date();
    for (const [position, page] of pages.entries()) {
      if (page.sortOrder === position + 1) continue;
      await tx.update(websitePages).set({ sortOrder: position + 1, updatedAt })
        .where(eq(websitePages.id, page.id));
    }
    await writeAuditLog(tx, {
      actorUserId: opts.actorUserId,
      clubId: opts.clubId,
      action: "website.page_reordered",
      resourceType: "website_page",
      resourceId: current.id,
      newValues: { position: target + 1 },
    });
    return { ok: true } as const;
  });
}

/** Delete a page and its versions. The last page cannot be removed. */
export async function deleteWebsitePage(
  db: Db,
  opts: { clubId: string; pageId: string; actorUserId: string },
): Promise<{ ok: true } | { ok: false; code: "not_found" | "last_page" }> {
  const site = await getOrCreateClubWebsite(db, opts.clubId);
  const pages = await db
    .select({ id: websitePages.id, isHome: websitePages.isHome })
    .from(websitePages)
    .where(eq(websitePages.websiteId, site.id));
  const target = pages.find((page) => page.id === opts.pageId);
  if (!target) return { ok: false, code: "not_found" };
  if (pages.length <= 1) return { ok: false, code: "last_page" };

  return db.transaction(async (tx) => {
    await tx.delete(websitePages).where(eq(websitePages.id, opts.pageId));
    // Promote another page to home so the site always has a root.
    if (target.isHome) {
      const [next] = await tx
        .select({ id: websitePages.id })
        .from(websitePages)
        .where(eq(websitePages.websiteId, site.id))
        .orderBy(asc(websitePages.sortOrder))
        .limit(1);
      if (next) {
        await tx
          .update(websitePages)
          .set({ isHome: true, updatedAt: new Date() })
          .where(eq(websitePages.id, next.id));
      }
    }
    await writeAuditLog(tx, {
      actorUserId: opts.actorUserId,
      clubId: opts.clubId,
      action: "website.page_deleted",
      resourceType: "website_page",
      resourceId: opts.pageId,
    });
    return { ok: true } as const;
  });
}

/** Copy a page (draft blocks included) under a new address. */
export async function duplicateWebsitePage(
  db: Db,
  opts: { clubId: string; pageId: string; actorUserId: string },
): Promise<WebsiteWriteResult> {
  const site = await getOrCreateClubWebsite(db, opts.clubId);
  const [page] = await db
    .select({ id: websitePages.id, slug: websitePages.slug, title: websitePages.title })
    .from(websitePages)
    .where(and(eq(websitePages.id, opts.pageId), eq(websitePages.websiteId, site.id)))
    .limit(1);
  if (!page) return { ok: false, code: "not_found" };

  const [draft] = await db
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

  // Find a free address: "<slug>-copy", "<slug>-copy-2", …
  let candidate = slugifyPage(`${page.slug}-copy`);
  for (let attempt = 2; attempt < 50; attempt += 1) {
    const [clash] = await db
      .select({ id: websitePages.id })
      .from(websitePages)
      .where(and(eq(websitePages.websiteId, site.id), eq(websitePages.slug, candidate)))
      .limit(1);
    if (!clash) break;
    candidate = slugifyPage(`${page.slug}-copy-${attempt}`);
  }

  return db.transaction(async (tx) => {
    const [maxOrder] = await tx
      .select({ max: sql<number>`coalesce(max(${websitePages.sortOrder}), 0)` })
      .from(websitePages)
      .where(eq(websitePages.websiteId, site.id));
    const [created] = await tx
      .insert(websitePages)
      .values({
        websiteId: site.id,
        slug: candidate,
        title: `${page.title} (copy)`.slice(0, 200),
        published: false,
        isHome: false,
        showInNav: true,
        sortOrder: Number(maxOrder?.max ?? 0) + 1,
        updatedAt: new Date(),
      })
      .returning({ id: websitePages.id });
    await tx.insert(websitePageVersions).values({
      pageId: created.id,
      versionNumber: 1,
      blocks: (draft?.blocks ?? []) as Record<string, unknown>[],
      isPublishedSnapshot: false,
      createdBy: opts.actorUserId,
    });
    await writeAuditLog(tx, {
      actorUserId: opts.actorUserId,
      clubId: opts.clubId,
      action: "website.page_duplicated",
      resourceType: "website_page",
      resourceId: created.id,
      newValues: { from: opts.pageId, slug: candidate },
    });
    return { ok: true, pageId: created.id } as const;
  });
}

/** Persist the site theme (colours, font, width). */
export async function saveWebsiteTheme(
  db: Db,
  opts: { clubId: string; actorUserId: string; theme: unknown },
): Promise<{ ok: true; theme: WebsiteTheme }> {
  const site = await getOrCreateClubWebsite(db, opts.clubId);
  const theme = normaliseTheme(opts.theme);
  await db
    .update(clubWebsites)
    .set({ themeConfig: theme as unknown as Record<string, unknown>, updatedAt: new Date() })
    .where(eq(clubWebsites.id, site.id));
  await writeAuditLog(db, {
    actorUserId: opts.actorUserId,
    clubId: opts.clubId,
    action: "website.theme_updated",
    resourceType: "club_website",
    resourceId: site.id,
    newValues: theme as unknown as Record<string, unknown>,
  });
  return { ok: true, theme };
}

/** Open the site using its already published pages. */
export async function publishClubWebsite(
  db: Db,
  opts: { clubId: string; actorUserId: string },
): Promise<{ ok: true } | { ok: false; code: "no_pages" | "home_unpublished" }> {
  const site = await getOrCreateClubWebsite(db, opts.clubId);
  return db.transaction(async (tx) => {
    const [current] = await tx.select({ status: clubWebsites.publicationStatus })
      .from(clubWebsites).where(eq(clubWebsites.id, site.id)).for("update");
    if (current?.status === "published") return { ok: true } as const;

    const pages = await tx
      .select({ id: websitePages.id, isHome: websitePages.isHome, published: websitePages.published })
      .from(websitePages)
      .where(eq(websitePages.websiteId, site.id))
      .orderBy(asc(websitePages.sortOrder), asc(websitePages.title));
    const home = pages.find((page) => page.isHome) ?? pages[0];
    if (!home) return { ok: false, code: "no_pages" } as const;
    if (!home.published) return { ok: false, code: "home_unpublished" } as const;

    const pageIds = pages.filter((page) => page.published).map((page) => page.id);
    await tx.update(clubWebsites)
      .set({ publicationStatus: "published", updatedAt: new Date() })
      .where(eq(clubWebsites.id, site.id));
    await tx.insert(websitePublications).values({
      websiteId: site.id,
      publishedBy: opts.actorUserId,
      snapshot: { pageIds, publishedAt: new Date().toISOString() },
    });
    await writeAuditLog(tx, {
      actorUserId: opts.actorUserId,
      clubId: opts.clubId,
      action: "website.published",
      resourceType: "club_website",
      resourceId: site.id,
      newValues: { pageCount: pageIds.length },
    });
    return { ok: true } as const;
  });
}

/** Take the public site offline while retaining its published page snapshots. */
export async function unpublishClubWebsite(
  db: Db,
  opts: { clubId: string; actorUserId: string },
): Promise<void> {
  await db.transaction(async (tx) => {
    const [site] = await tx.update(clubWebsites)
      .set({ publicationStatus: "unpublished", updatedAt: new Date() })
      .where(and(eq(clubWebsites.clubId, opts.clubId), eq(clubWebsites.publicationStatus, "published")))
      .returning({ id: clubWebsites.id });
    if (!site) return;
    await writeAuditLog(tx, {
      actorUserId: opts.actorUserId,
      clubId: opts.clubId,
      action: "website.unpublished",
      resourceType: "club_website",
      resourceId: site.id,
    });
  });
}

export interface PublicPage {
  slug: string;
  title: string;
  blocks: ContentBlock[];
  isHome: boolean;
  showInNav: boolean;
}

export interface PublicSite {
  websiteId: string;
  clubId: string;
  clubName: string;
  clubSlug: string;
  logoUrl: string | null;
  primaryColour: string | null;
  secondaryColour: string | null;
  theme: WebsiteTheme;
  pages: PublicPage[];
  /** Slug of the page served at the site root. */
  homeSlug: string | null;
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
    SELECT c.id AS club_id, c.name AS club_name, c.slug AS club_slug, c.logo_url, c.primary_colour,
           c.secondary_colour, w.id AS website_id, w.publication_status, w.theme_config
    FROM clubs c
    JOIN club_websites w ON w.club_id = c.id
    WHERE lower(c.slug) = ${clubSlug.trim().toLowerCase()}
      AND w.publication_status = 'published'
    LIMIT 1
  `);
  const site = (rows as unknown as Array<{
    club_id: string;
    club_name: string;
    club_slug: string;
    logo_url: string | null;
    primary_colour: string | null;
    secondary_colour: string | null;
    website_id: string;
    theme_config: unknown;
  }>)[0];
  if (!site) return null;

  const pages = await db
    .select({
      id: websitePages.id,
      slug: websitePages.slug,
      title: websitePages.title,
      isHome: websitePages.isHome,
      showInNav: websitePages.showInNav,
    })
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

  const home = pages.find((page) => page.isHome) ?? pages[0];
  if (!home) return null;
  return {
    websiteId: site.website_id,
    clubId: site.club_id,
    clubName: site.club_name,
    clubSlug: site.club_slug,
    logoUrl: site.logo_url,
    primaryColour: site.primary_colour,
    secondaryColour: site.secondary_colour,
    theme: normaliseTheme(site.theme_config),
    homeSlug: home.slug,
    pages: pages.map((page) => ({
      slug: page.slug,
      title: page.title,
      blocks: snapshots.get(page.id) ?? [],
      isHome: page.isHome,
      showInNav: page.showInNav,
    })),
  };
}

/* ------------------------------------------------------------------ */
/* Public enquiries                                                    */
/* ------------------------------------------------------------------ */

export interface EnquirySummary {
  id: string;
  name: string;
  email: string;
  message: string;
  handledAt: Date | null;
  createdAt: Date;
}

/**
 * Record a message from a public contact form.
 *
 * The club is resolved from the PUBLISHED site slug, so a draft site cannot
 * receive messages and a caller cannot post into an arbitrary club.
 */
export async function createWebsiteEnquiry(
  db: Db,
  opts: { clubSlug: string; name: string; email: string; message: string },
): Promise<{ ok: true; enquiryId: string; clubId: string; contactEmail: string | null; clubName: string } | { ok: false; code: "not_found" }> {
  const rows = await db.execute(sql`
    SELECT c.id AS club_id, w.id AS website_id, c.contact_email, c.name AS club_name
    FROM clubs c
    JOIN club_websites w ON w.club_id = c.id
    WHERE lower(c.slug) = ${opts.clubSlug.trim().toLowerCase()}
      AND w.publication_status = 'published'
    LIMIT 1
  `);
  const site = (rows as unknown as Array<{ club_id: string; website_id: string; contact_email: string | null; club_name: string }>)[0];
  if (!site) return { ok: false, code: "not_found" };

  const [created] = await db
    .insert(websiteEnquiries)
    .values({
      clubId: site.club_id,
      websiteId: site.website_id,
      name: opts.name.slice(0, 200),
      email: opts.email.slice(0, 255),
      message: opts.message.slice(0, 4000),
    })
    .returning({ id: websiteEnquiries.id });
  return { ok: true, enquiryId: created.id, clubId: site.club_id, contactEmail: site.contact_email, clubName: site.club_name };
}

export async function listWebsiteEnquiries(db: Db, clubId: string): Promise<EnquirySummary[]> {
  const rows = await db
    .select({
      id: websiteEnquiries.id,
      name: websiteEnquiries.name,
      email: websiteEnquiries.email,
      message: websiteEnquiries.message,
      handledAt: websiteEnquiries.handledAt,
      createdAt: websiteEnquiries.createdAt,
    })
    .from(websiteEnquiries)
    .where(eq(websiteEnquiries.clubId, clubId))
    .orderBy(desc(websiteEnquiries.createdAt))
    .limit(200);
  return rows;
}

export async function markEnquiryHandled(
  db: Db,
  opts: { clubId: string; enquiryId: string; actorUserId: string; handled: boolean },
): Promise<{ ok: true; enquiry: EnquirySummary } | { ok: false; code: "not_found" }> {
  return db.transaction(async (tx) => {
    const [enquiry] = await tx
      .update(websiteEnquiries)
      .set({ handledAt: opts.handled ? new Date() : null })
      .where(and(eq(websiteEnquiries.id, opts.enquiryId), eq(websiteEnquiries.clubId, opts.clubId)))
      .returning({
        id: websiteEnquiries.id,
        name: websiteEnquiries.name,
        email: websiteEnquiries.email,
        message: websiteEnquiries.message,
        handledAt: websiteEnquiries.handledAt,
        createdAt: websiteEnquiries.createdAt,
      });
    if (!enquiry) return { ok: false, code: "not_found" } as const;
    await writeAuditLog(tx, {
      actorUserId: opts.actorUserId,
      clubId: opts.clubId,
      action: opts.handled ? "website.enquiry_handled" : "website.enquiry_reopened",
      resourceType: "website_enquiry",
      resourceId: opts.enquiryId,
    });
    return { ok: true, enquiry } as const;
  });
}
