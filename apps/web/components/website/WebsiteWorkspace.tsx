"use client";

import * as React from "react";
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Modal,
  Select,
  TextInput,
  Textarea,
} from "@teambaze/ui";
import {
  websiteApi,
  type ContentBlock,
  type WebsitePage,
  type WebsiteState,
} from "../../lib/club-ops-api";
import "./website.css";
import {
  FileText,
  Globe,
  Plus,
  RefreshCw,
  Rocket,
} from "lucide-react";

const BLOCK_KINDS = [
  { value: "heading", label: "Heading" },
  { value: "paragraph", label: "Paragraph" },
  { value: "contact", label: "Contact details" },
  { value: "teams", label: "Teams list" },
  { value: "fixtures", label: "Upcoming fixtures" },
];

function message(error: string, fallback: string): string {
  const known: Record<string, string> = {
    forbidden: "Your role does not allow that change.",
    unauthenticated: "Your session expired. Sign in again.",
    not_found: "That page no longer exists in this club.",
    duplicate_slug: "A page with that address already exists.",
    invalid_slug: "That title cannot form a page address.",
    no_pages: "Create at least one page before publishing.",
    unpublished_pages: "Some pages are still drafts — publish them first.",
    network_error: "Could not reach the server. Check your connection and try again.",
  };
  return known[error] ?? fallback;
}

export function WebsiteWorkspace({
  clubId,
  permissions,
  clubSlug,
}: {
  clubId: string;
  permissions: string[];
  clubSlug: string;
}) {
  const canManage = permissions.includes("website.manage");
  const canPublish = permissions.includes("website.publish");

  const [state, setState] = React.useState<WebsiteState | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [reloadToken, setReloadToken] = React.useState(0);

  const [createOpen, setCreateOpen] = React.useState(false);
  const [newTitle, setNewTitle] = React.useState("");
  const [createBusy, setCreateBusy] = React.useState(false);
  const [createError, setCreateError] = React.useState<string | null>(null);

  const [editing, setEditing] = React.useState<WebsitePage | null>(null);
  const [publishBusy, setPublishBusy] = React.useState(false);

  const refresh = React.useCallback(() => setReloadToken((n) => n + 1), []);

  React.useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    websiteApi
      .get(clubId)
      .then((result) => {
        if (controller.signal.aborted) return;
        if (!result.ok) {
          setError(message(result.error, "The website could not be loaded."));
          return;
        }
        setState(result.data.website);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [clubId, reloadToken]);

  async function createPage(e: React.FormEvent) {
    e.preventDefault();
    setCreateBusy(true);
    setCreateError(null);
    const result = await websiteApi.createPage(clubId, { title: newTitle.trim() });
    setCreateBusy(false);
    if (!result.ok) {
      setCreateError(message(result.error, "That page could not be created."));
      return;
    }
    setNewTitle("");
    setCreateOpen(false);
    refresh();
  }

  async function publishSite() {
    setPublishBusy(true);
    setError(null);
    setNotice(null);
    const result = await websiteApi.publishSite(clubId);
    setPublishBusy(false);
    if (!result.ok) {
      setError(message(result.error, "The site could not be published."));
      return;
    }
    setNotice("Your website is live.");
    refresh();
  }

  const pages = state?.pages ?? [];
  const publishedCount = pages.filter((page) => page.published).length;
  const isLive = state?.publicationStatus === "published";

  return (
    <div className="tb-page">
      <div className="tb-page__head">
        <div>
          <div className="tb-row" style={{ gap: "var(--d-space-sm)" }}>
            <h1>Club Website Builder</h1>
            <Badge tone={isLive ? "mint" : "slate"}>{isLive ? "LIVE" : "DRAFT"}</Badge>
          </div>
          <p>
            Build your public club site from structured blocks. Nothing is visible to the public
            until you publish.
          </p>
        </div>
        <div className="tb-dash-toolbar">
          <span className="tb-dash-select" aria-label="Publication status">
            <RefreshCw size={20} aria-hidden="true" />
            {isLive ? "Sync: Active" : "Not published"}
          </span>
          {canManage && (
            <Button variant="secondary" onClick={() => setCreateOpen(true)}>
              <Plus size={18} aria-hidden="true" />
              Add Page
            </Button>
          )}
          {canPublish && (
            <Button onClick={publishSite} loading={publishBusy} disabled={pages.length === 0}>
              <Rocket size={20} aria-hidden="true" />
              {isLive ? "Republish Site" : "Publish Site"}
            </Button>
          )}
        </div>
      </div>

      {error && <Alert tone="warning" title="Website">{error}</Alert>}
      {notice && <Alert tone="success" title="Published">{notice}</Alert>}

      <div className="tb-split">
        <div className="tb-stack">
          <Card>
            <div className="tb-cardhead">
              <div>
                <h2>Publication</h2>
                <p className="tb-dash-caption">What the public can see right now</p>
              </div>
              <Badge tone={isLive ? "mint" : "slate"}>
                {state?.publicationStatus ?? "draft"}
              </Badge>
            </div>
            <p className="tb-auth__help">
              {publishedCount} of {pages.length} page{pages.length === 1 ? "" : "s"} published.
              {isLive ? (
                <>
                  {" "}
                  Live at{" "}
                  <a className="tb-link" href={`/${clubSlug}`} target="_blank" rel="noreferrer">
                    /{clubSlug}
                  </a>
                  .
                </>
              ) : (
                " The public site is not visible yet."
              )}
            </p>
          </Card>

          <Card>
            <div className="tb-cardhead">
              <div>
                <h2>Site Content &amp; Media</h2>
                <p className="tb-dash-caption">Pages and the blocks that build them</p>
              </div>
              <Badge tone="slate">{pages.length} total</Badge>
            </div>
            {loading ? (
              <p className="tb-auth__help">Loading pages…</p>
            ) : pages.length === 0 ? (
              <EmptyState
                title="No pages yet"
                description="Add a home page to start building your club website."
              />
            ) : (
              <ul className="tb-list">
                {pages.map((page) => (
                  <li key={page.id} className="tb-dash-row">
                    <div className="tb-dash-row__main">
                      <span className="tb-dash-kpiicon" aria-hidden="true">
                        <FileText size={20} />
                      </span>
                      <div className="tb-dash-row__body">
                        <p className="tb-dash-row__title">{page.title}</p>
                        <p className="tb-dash-row__sub">
                          /{page.slug} · {page.blocks.length} block
                          {page.blocks.length === 1 ? "" : "s"}
                        </p>
                      </div>
                    </div>
                    <div className="tb-dash-row__side">
                      <Badge tone={page.published ? "mint" : "slate"}>
                        {page.published ? "published" : "draft"}
                      </Badge>
                      {canManage && (
                        <Button variant="secondary" onClick={() => setEditing(page)}>
                          Edit
                        </Button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="tb-stack">
          <Card>
            <div className="tb-cardhead">
              <div>
                <h2>Public Live Preview</h2>
                <p className="tb-dash-caption">Opens the published site</p>
              </div>
            </div>
            <div className="tb-web-preview">
              <div className="tb-web-preview__bar" aria-hidden="true">
                <span className="tb-web-preview__dot" />
                <span className="tb-web-preview__dot" />
                <span className="tb-web-preview__dot" />
                <span className="tb-web-preview__url">/{clubSlug}</span>
              </div>
              <div className="tb-web-preview__body">
                <Globe size={20} aria-hidden="true" />
                <p className="tb-dash-caption">
                  {isLive
                    ? "Your club site is published and reachable at this address."
                    : "Publish at least one page to make the site public."}
                </p>
                <a
                  className="tb-btn tb-btn--secondary tb-btn--sm"
                  href={`/${clubSlug}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open live site
                </a>
              </div>
            </div>
          </Card>

          <Card>
            <div className="tb-cardhead">
              <div>
                <h2>Theme &amp; Design</h2>
                <p className="tb-dash-caption">Branding applied to the public site</p>
              </div>
            </div>
            <dl className="tb-kv">
              <dt>Club</dt>
              <dd>{clubSlug}</dd>
              <dt>Pages</dt>
              <dd>{pages.length}</dd>
              <dt>Published</dt>
              <dd>{publishedCount}</dd>
            </dl>
            <p className="tb-dash-caption" style={{ marginTop: "var(--d-space-md)" }}>
              Theme editing is managed from club branding in Settings.
            </p>
          </Card>
        </div>
      </div>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Add a page">
        <form className="tb-club__form" onSubmit={createPage}>
          <TextInput
            label="Page title"
            id="new-page-title"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="e.g. About us"
            required
          />
          {createError && <Alert tone="warning" title="Could not add page">{createError}</Alert>}
          <div className="tb-website-modal__actions">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={createBusy} disabled={newTitle.trim().length < 2}>
              Add page
            </Button>
          </div>
        </form>
      </Modal>

      {editing && (
        <PageEditor
          clubId={clubId}
          page={editing}
          canPublish={canPublish}
          onClose={() => setEditing(null)}
          onChanged={refresh}
        />
      )}
    </div>
  );
}

function PageEditor({
  clubId,
  page,
  canPublish,
  onClose,
  onChanged,
}: {
  clubId: string;
  page: WebsitePage;
  canPublish: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [title, setTitle] = React.useState(page.title);
  const [blocks, setBlocks] = React.useState<ContentBlock[]>(
    page.blocks.length ? page.blocks : [{ kind: "heading", text: page.title }],
  );
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [saved, setSaved] = React.useState(false);
  const [published, setPublished] = React.useState(page.published);

  function updateBlock(index: number, patch: Partial<ContentBlock>) {
    setBlocks((current) =>
      current.map((block, position) => (position === index ? { ...block, ...patch } : block)),
    );
    setSaved(false);
  }

  function addBlock() {
    setBlocks((current) => [...current, { kind: "paragraph", text: "" }]);
    setSaved(false);
  }

  function removeBlock(index: number) {
    setBlocks((current) => current.filter((_, position) => position !== index));
    setSaved(false);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const result = await websiteApi.savePage(clubId, page.id, {
      title: title.trim(),
      blocks: blocks.filter((block) => block.kind !== "paragraph" || (block.text ?? "").trim()),
    });
    setBusy(false);
    if (!result.ok) {
      setError(message(result.error, "That page could not be saved."));
      return;
    }
    setSaved(true);
    onChanged();
  }

  async function togglePublished() {
    setBusy(true);
    setError(null);
    const result = await websiteApi.setPublished(clubId, page.id, !published);
    setBusy(false);
    if (!result.ok) {
      setError(message(result.error, "That page could not be published."));
      return;
    }
    setPublished(!published);
    onChanged();
  }

  return (
    <Modal open onClose={onClose} title={`Edit — ${page.title}`}>
      <form className="tb-club__form" onSubmit={save}>
        <TextInput
          label="Page title"
          id="edit-page-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
        />

        <div className="tb-website-blocks">
          {blocks.map((block, index) => (
            <div className="tb-website-block" key={index}>
              <Select
                label={`Block ${index + 1}`}
                id={`block-kind-${index}`}
                value={block.kind}
                onChange={(e) => updateBlock(index, { kind: e.target.value })}
                options={BLOCK_KINDS}
              />
              {block.kind === "paragraph" ? (
                <Textarea
                  label="Text"
                  id={`block-text-${index}`}
                  value={block.text ?? ""}
                  onChange={(e) => updateBlock(index, { text: e.target.value })}
                  rows={3}
                />
              ) : block.kind === "heading" ? (
                <TextInput
                  label="Heading text"
                  id={`block-text-${index}`}
                  value={block.text ?? ""}
                  onChange={(e) => updateBlock(index, { text: e.target.value })}
                />
              ) : (
                <p className="tb-auth__help">
                  {block.kind === "contact"
                    ? "Renders the club's contact details from Settings."
                    : block.kind === "teams"
                      ? "Renders your live team list."
                      : "Renders your upcoming fixtures."}
                </p>
              )}
              <Button type="button" variant="secondary" onClick={() => removeBlock(index)}>
                Remove block
              </Button>
            </div>
          ))}
        </div>

        <Button type="button" variant="secondary" onClick={addBlock}>
          Add block
        </Button>

        {error && <Alert tone="warning" title="Could not save">{error}</Alert>}
        {saved && <Alert tone="success" title="Saved">Your changes are saved as a draft.</Alert>}

        <div className="tb-website-modal__actions">
          <Button type="button" variant="secondary" onClick={onClose}>
            Close
          </Button>
          {canPublish && (
            <Button type="button" variant="secondary" onClick={togglePublished} loading={busy}>
              {published ? "Unpublish page" : "Publish page"}
            </Button>
          )}
          <Button type="submit" loading={busy} disabled={title.trim().length < 2}>
            Save draft
          </Button>
        </div>
      </form>
    </Modal>
  );
}
