"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Alert, Badge, Button, EmptyState, Modal, TextInput, Textarea } from "@teambaze/ui";
import { websiteApi, type WebsiteArticle, type WebsiteArticleDraft } from "../../lib/club-ops-api";

const blank = { title: "", summary: "", body: "" };

export function WebsiteNews({ clubId, clubSlug, canPublish, siteLive, onClose }: {
  clubId: string;
  clubSlug: string;
  canPublish: boolean;
  siteLive: boolean;
  onClose: () => void;
}) {
  const [rows, setRows] = useState<WebsiteArticle[] | null>(null);
  const [selection, setSelection] = useState<WebsiteArticle | "new" | null>(null);
  const [draft, setDraft] = useState<WebsiteArticleDraft>(blank);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"save" | "publish" | "unpublish" | null>(null);
  const [dirty, setDirty] = useState(false);
  const article = selection === "new" ? null : selection;

  useEffect(() => {
    let active = true;
    websiteApi.listArticles(clubId).then((result) => {
      if (!active) return;
      if (result.ok) setRows(result.data.articles);
      else setError("Could not load articles.");
    });
    return () => { active = false; };
  }, [clubId]);

  function select(value: WebsiteArticle | "new" | null) {
    setSelection(value);
    setDraft(value && value !== "new" ? value : blank);
    setDirty(false);
    setError(null);
  }

  function edit(key: keyof WebsiteArticleDraft, value: string) {
    setDraft((current) => ({ ...current, [key]: value }));
    setDirty(true);
  }

  function store(saved: WebsiteArticle) {
    setRows((current) => [saved, ...(current ?? []).filter((row) => row.id !== saved.id)]);
    select(saved);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy("save");
    setError(null);
    const { title, summary, body } = draft;
    const content = { title, summary, body };
    const result = article
      ? await websiteApi.updateArticle(clubId, article.id, { action: "save", ...content })
      : await websiteApi.createArticle(clubId, content);
    setBusy(null);
    if (result.ok) store(result.data.article);
    else setError(result.error === "duplicate_slug"
      ? "An article already uses that address. Choose a different title."
      : "Could not save the article.");
  }

  async function setPublication(action: "publish" | "unpublish") {
    if (!article || busy || dirty) return;
    setBusy(action);
    setError(null);
    const result = await websiteApi.updateArticle(clubId, article.id, { action });
    setBusy(null);
    if (result.ok) store(result.data.article);
    else setError(result.error === "incomplete_article" ? "Add article text before publishing." : "Could not update publication.");
  }

  return (
    <Modal open onClose={() => { if (!dirty && !busy) onClose(); }} title="Club news">
      {error && <Alert tone="danger" title="Club news">{error}</Alert>}
      {selection ? (
        <form className="tb-builder__fields" onSubmit={save}>
          <TextInput id="article-title" label="Headline" value={draft.title} maxLength={200} disabled={busy !== null} required onChange={(event) => edit("title", event.target.value)} />
          <Textarea id="article-summary" label="Summary" value={draft.summary} maxLength={400} rows={2} disabled={busy !== null} onChange={(event) => edit("summary", event.target.value)} />
          <Textarea id="article-body" label="Article" value={draft.body} maxLength={20000} rows={8} disabled={busy !== null} onChange={(event) => edit("body", event.target.value)} />
          {article?.publishedAt && siteLive && (
            <a className="tb-link" href={`/${clubSlug}/news/${article.slug}`} target="_blank" rel="noreferrer">View published article</a>
          )}
          <div className="tb-member-form__actions">
            <Button variant="secondary" type="button" disabled={busy !== null} onClick={() => select(null)}>
              {dirty ? "Discard changes" : "Back to articles"}
            </Button>
            {canPublish && article?.publishedAt && (
              <Button variant="secondary" type="button" disabled={dirty || busy !== null} loading={busy === "unpublish"} onClick={() => void setPublication("unpublish")}>
                Unpublish
              </Button>
            )}
            {canPublish && article && (
              <Button variant="secondary" type="button" disabled={dirty || !draft.body.trim() || busy !== null} loading={busy === "publish"} onClick={() => void setPublication("publish")}>
                {article.publishedAt ? "Publish updates" : "Publish article"}
              </Button>
            )}
            <Button type="submit" disabled={!draft.title.trim() || !dirty || busy !== null} loading={busy === "save"}>
              Save draft
            </Button>
          </div>
        </form>
      ) : (
        <>
          <Button variant="secondary" onClick={() => select("new")}>New article</Button>
          {!error && !rows && <p role="status">Loading articles…</p>}
          {rows?.length === 0 && (
            <EmptyState title="No articles yet" description="Add a news block to a page to display your published articles." />
          )}
          {Boolean(rows?.length) && (
            <ul className="tb-builder__enquiries">
              {rows?.map((row) => (
                <li key={row.id} className="tb-builder__article-row">
                  <Button variant="secondary" onClick={() => select(row)}>{row.title}</Button>
                  <Badge tone={row.publishedAt ? "mint" : "slate"}>{row.publishedAt ? "Published" : "Draft"}</Badge>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Modal>
  );
}
