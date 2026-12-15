import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  applyWebsiteTemplate,
  createWebsiteArticle,
  getPublicSite,
  getPublicWebsiteArticle,
  getWebsiteState,
  moveWebsitePage,
  publishClubWebsite,
  saveWebsitePageDraft,
  setWebsitePagePublished,
  unpublishClubWebsite,
  updateWebsiteArticle,
} from "../src/index.js";
import { createClub, createUser, testDb, truncateAll } from "./helpers.js";

const { db, client } = testDb();
let clubId: string;
let actorUserId: string;

beforeEach(async () => {
  await truncateAll(client);
  actorUserId = await createUser(db, "website-editor@example.test");
  clubId = await createClub(db, "cricket-publishing", actorUserId);
});

afterAll(() => client.end());

async function addTemplate() {
  await applyWebsiteTemplate(db, { clubId, actorUserId, templateKey: "matchday" });
  return getWebsiteState(db, clubId);
}

describe("club website publishing", () => {
  it("applies a template once and preserves edited pages on retry", async () => {
    const initial = await addTemplate();
    const home = initial.pages.find((page) => page.isHome)!;
    expect(initial.pages.filter((page) => page.isHome)).toHaveLength(1);
    expect(initial.pages.map((page) => page.slug)).toEqual(["home", "matches", "teams", "news", "contact"]);
    expect(initial.pages.every((page) => !page.published && page.blocks.length > 0)).toBe(true);

    const blocks = [{ kind: "heading", text: "Our edited home" }];
    await saveWebsitePageDraft(db, { clubId, actorUserId, pageId: home.id, blocks });
    expect(await applyWebsiteTemplate(db, { clubId, actorUserId, templateKey: "matchday" }))
      .toMatchObject({ ok: true, created: 0, skipped: 5 });

    const current = await getWebsiteState(db, clubId);
    expect(current.pages.find((page) => page.id === home.id)?.blocks).toEqual(blocks);
  });

  it("moves a page one position and keeps stable order on subsequent reads", async () => {
    const initial = await addTemplate();
    const teams = initial.pages.find((page) => page.slug === "teams")!;
    expect(await moveWebsitePage(db, { clubId, actorUserId, pageId: teams.id, move: "up" })).toEqual({ ok: true });
    expect((await getWebsiteState(db, clubId)).pages.map((page) => page.slug))
      .toEqual(["home", "teams", "matches", "news", "contact"]);
  });

  it("launches with a published home and private drafts, and releases home edits explicitly", async () => {
    const state = await addTemplate();
    const home = state.pages.find((page) => page.isHome)!;
    expect(await publishClubWebsite(db, { clubId, actorUserId }))
      .toEqual({ ok: false, code: "home_unpublished" });
    await setWebsitePagePublished(db, { clubId, actorUserId, pageId: home.id, published: true });
    expect(await getPublicSite(db, "cricket-publishing")).toBeNull();
    expect(await publishClubWebsite(db, { clubId, actorUserId })).toEqual({ ok: true });
    expect((await getPublicSite(db, "cricket-publishing"))?.pages.map((page) => page.slug)).toEqual(["home"]);

    const blocks = [{ kind: "heading", text: "Saved home edits" }];
    await saveWebsitePageDraft(db, { clubId, actorUserId, pageId: home.id, blocks });
    await publishClubWebsite(db, { clubId, actorUserId });
    expect((await getPublicSite(db, "cricket-publishing"))?.pages[0]?.blocks).toEqual(home.blocks);

    await setWebsitePagePublished(db, { clubId, actorUserId, pageId: home.id, published: true });
    expect((await getPublicSite(db, "cricket-publishing"))?.pages[0]?.blocks).toEqual(blocks);

    await unpublishClubWebsite(db, { clubId, actorUserId });
    expect(await getPublicSite(db, "cricket-publishing")).toBeNull();
    await publishClubWebsite(db, { clubId, actorUserId });
    expect((await getPublicSite(db, "cricket-publishing"))?.pages[0]?.blocks).toEqual(blocks);
  });

  it("keeps news drafts and edits private, scopes articles to their club, and supports withdrawal", async () => {
    const { websiteId } = await addTemplate();
    const content = { title: "Club story", summary: "A short update", body: "The original story." };
    const created = await createWebsiteArticle(db, { clubId, actorUserId, content });
    if (!created.ok) throw Error(created.code);
    const { id: articleId, slug } = created.article;
    const otherClub = await createClub(db, "other-cricket", actorUserId);
    const otherSite = await getWebsiteState(db, otherClub);

    expect(await getPublicWebsiteArticle(db, websiteId, slug)).toBeNull();
    expect(await updateWebsiteArticle(db, {
      clubId: otherClub, articleId, actorUserId, change: { action: "publish" },
    })).toEqual({ ok: false, code: "not_found" });
    expect(await updateWebsiteArticle(db, {
      clubId, articleId, actorUserId, change: { action: "publish" },
    })).toMatchObject({ ok: true });
    expect(await getPublicWebsiteArticle(db, otherSite.websiteId, slug)).toBeNull();
    expect((await getPublicWebsiteArticle(db, websiteId, slug))?.content).toEqual(content);

    await updateWebsiteArticle(db, {
      clubId, articleId, actorUserId, change: { action: "save", content: { ...content, body: "Draft correction." } },
    });
    expect((await getPublicWebsiteArticle(db, websiteId, slug))?.content).toEqual(content);

    await updateWebsiteArticle(db, { clubId, articleId, actorUserId, change: { action: "unpublish" } });
    expect(await getPublicWebsiteArticle(db, websiteId, slug)).toBeNull();
  });
});
