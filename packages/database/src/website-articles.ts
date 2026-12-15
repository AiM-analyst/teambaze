import { randomUUID } from "node:crypto";
import { and, desc, eq, isNotNull } from "drizzle-orm";
import { writeAuditLog } from "./audit.js";
import type { Db } from "./client.js";
import { websiteArticles, type WebsiteArticleContent } from "./schema/index.js";
import { slugifyPage } from "./website-blocks.js";
import { getOrCreateClubWebsite } from "./website-management.js";

const editorFields = {
  id: websiteArticles.id,
  slug: websiteArticles.slug,
  title: websiteArticles.title,
  summary: websiteArticles.summary,
  body: websiteArticles.body,
  publishedAt: websiteArticles.publishedAt,
};

type Article = Pick<typeof websiteArticles.$inferSelect, keyof typeof editorFields>;
type ArticleWriteResult =
  | { ok: true; article: Article }
  | { ok: false; code: "duplicate_slug" | "not_found" | "incomplete_article" };

export async function listWebsiteArticles(db: Db, clubId: string): Promise<Article[]> {
  const site = await getOrCreateClubWebsite(db, clubId);
  return db.select(editorFields).from(websiteArticles)
    .where(eq(websiteArticles.websiteId, site.id))
    .orderBy(desc(websiteArticles.updatedAt))
    .limit(200);
}

export async function createWebsiteArticle(
  db: Db,
  opts: { clubId: string; actorUserId: string; content: WebsiteArticleContent },
): Promise<ArticleWriteResult> {
  const site = await getOrCreateClubWebsite(db, opts.clubId);
  const slug = slugifyPage(opts.content.title) || `article-${randomUUID()}`;
  return db.transaction(async (tx) => {
    const [article] = await tx.insert(websiteArticles)
      .values({ websiteId: site.id, slug, ...opts.content })
      .onConflictDoNothing({ target: [websiteArticles.websiteId, websiteArticles.slug] })
      .returning(editorFields);
    if (!article) return { ok: false, code: "duplicate_slug" } as const;
    await writeAuditLog(tx, {
      actorUserId: opts.actorUserId,
      clubId: opts.clubId,
      action: "website.article_created",
      resourceType: "website_article",
      resourceId: article.id,
    });
    return { ok: true, article } as const;
  });
}

type ArticleChange =
  | { action: "save"; content: WebsiteArticleContent }
  | { action: "publish" | "unpublish" };

export async function updateWebsiteArticle(
  db: Db,
  opts: { clubId: string; articleId: string; actorUserId: string; change: ArticleChange },
): Promise<ArticleWriteResult> {
  const site = await getOrCreateClubWebsite(db, opts.clubId);
  return db.transaction(async (tx) => {
    const predicate = and(eq(websiteArticles.websiteId, site.id), eq(websiteArticles.id, opts.articleId));
    const [draft] = await tx.select(editorFields).from(websiteArticles).where(predicate).for("update");
    if (!draft) return { ok: false, code: "not_found" } as const;

    const now = new Date();
    const patch: Partial<typeof websiteArticles.$inferInsert> = { updatedAt: now };
    const { change } = opts;
    if (change.action === "save") {
      Object.assign(patch, change.content);
    } else if (change.action === "publish") {
      if (!draft.body) return { ok: false, code: "incomplete_article" } as const;
      patch.publishedContent = { title: draft.title, summary: draft.summary, body: draft.body };
      patch.publishedAt = draft.publishedAt ?? now;
    } else {
      patch.publishedContent = null;
      patch.publishedAt = null;
    }

    const [article] = await tx.update(websiteArticles).set(patch).where(predicate).returning(editorFields);
    await writeAuditLog(tx, {
      actorUserId: opts.actorUserId,
      clubId: opts.clubId,
      action: `website.article_${change.action}`,
      resourceType: "website_article",
      resourceId: opts.articleId,
    });
    return { ok: true, article } as const;
  });
}

const publicFields = {
  slug: websiteArticles.slug,
  content: websiteArticles.publishedContent,
  publishedAt: websiteArticles.publishedAt,
};

export async function listPublicWebsiteArticles(db: Db, websiteId: string) {
  return db.select(publicFields).from(websiteArticles)
    .where(and(eq(websiteArticles.websiteId, websiteId), isNotNull(websiteArticles.publishedAt)))
    .orderBy(desc(websiteArticles.publishedAt))
    .limit(30);
}

export async function getPublicWebsiteArticle(db: Db, websiteId: string, slug: string) {
  const [article] = await db.select(publicFields).from(websiteArticles)
    .where(and(
      eq(websiteArticles.websiteId, websiteId),
      eq(websiteArticles.slug, slug),
      isNotNull(websiteArticles.publishedAt),
    ))
    .limit(1);
  return article?.content ? article : null;
}
