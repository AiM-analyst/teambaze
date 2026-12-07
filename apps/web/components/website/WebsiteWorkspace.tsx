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
  type BlockItem,
  type ContentBlock,
  type WebsitePage,
  type WebsiteState,
  type WebsiteTheme,
} from "../../lib/club-ops-api";
import "./website.css";
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Eye,
  Globe,
  Home,
  Image as ImageIcon,
  LayoutTemplate,
  Palette,
  Plus,
  Rocket,
  Trash2,
} from "lucide-react";

/* ------------------------------------------------------------------ */
/* Block catalogue                                                     */
/* ------------------------------------------------------------------ */

type FieldKind = "text" | "textarea" | "url" | "select" | "items";

interface BlockSpec {
  kind: string;
  label: string;
  description: string;
  fields: Array<{ key: keyof ContentBlock; label: string; kind: FieldKind; options?: string[] }>;
}

const BLOCK_SPECS: BlockSpec[] = [
  {
    kind: "hero",
    label: "Hero banner",
    description: "Large opening banner with a headline and button.",
    fields: [
      { key: "text", label: "Headline", kind: "text" },
      { key: "ctaLabel", label: "Button label", kind: "text" },
      { key: "ctaUrl", label: "Button link", kind: "url" },
      { key: "url", label: "Background image URL", kind: "url" },
    ],
  },
  {
    kind: "heading",
    label: "Heading",
    description: "A section title.",
    fields: [
      { key: "text", label: "Heading text", kind: "text" },
      { key: "level", label: "Size", kind: "select", options: ["2", "3"] },
    ],
  },
  {
    kind: "paragraph",
    label: "Paragraph",
    description: "Body text.",
    fields: [{ key: "text", label: "Text", kind: "textarea" }],
  },
  {
    kind: "image",
    label: "Image",
    description: "A single image with optional caption.",
    fields: [
      { key: "url", label: "Image URL", kind: "url" },
      { key: "alt", label: "Alt text", kind: "text" },
      { key: "caption", label: "Caption", kind: "text" },
    ],
  },
  {
    kind: "gallery",
    label: "Image gallery",
    description: "A grid of images.",
    fields: [{ key: "items", label: "Images", kind: "items" }],
  },
  {
    kind: "cta",
    label: "Call to action",
    description: "A short prompt with a button.",
    fields: [
      { key: "text", label: "Text", kind: "text" },
      { key: "ctaLabel", label: "Button label", kind: "text" },
      { key: "ctaUrl", label: "Button link", kind: "url" },
    ],
  },
  {
    kind: "stats",
    label: "Club stats",
    description: "A row of headline numbers.",
    fields: [{ key: "items", label: "Stats", kind: "items" }],
  },
  {
    kind: "sponsors",
    label: "Sponsors",
    description: "Sponsor names or logos.",
    fields: [{ key: "items", label: "Sponsors", kind: "items" }],
  },
  {
    kind: "social",
    label: "Social links",
    description: "Links to your social profiles.",
    fields: [{ key: "items", label: "Links", kind: "items" }],
  },
  {
    kind: "teams",
    label: "Teams list",
    description: "Live list of the club's active teams.",
    fields: [],
  },
  {
    kind: "fixtures",
    label: "Upcoming fixtures",
    description: "Live list of scheduled fixtures.",
    fields: [],
  },
  {
    kind: "contact",
    label: "Contact details",
    description: "The club's contact email, phone and address.",
    fields: [],
  },
  {
    kind: "enquiry",
    label: "Contact form",
    description: "A form visitors can use to send the club a message.",
    fields: [{ key: "text", label: "Form heading", kind: "text" }],
  },
  {
    kind: "video",
    label: "Video embed",
    description: "An embedded video URL.",
    fields: [{ key: "url", label: "Video URL", kind: "url" }],
  },
  {
    kind: "divider",
    label: "Divider",
    description: "A horizontal rule between sections.",
    fields: [],
  },
];

const SPEC_BY_KIND = new Map(BLOCK_SPECS.map((spec) => [spec.kind, spec]));

function message(error: string, fallback: string): string {
  const known: Record<string, string> = {
    forbidden: "Your role does not allow that change.",
    unauthenticated: "Your session expired. Sign in again.",
    not_found: "That page no longer exists in this club.",
    duplicate_slug: "A page with that address already exists.",
    invalid_slug: "That title cannot form a page address.",
    last_page: "A site needs at least one page.",
    no_pages: "Create at least one page before publishing.",
    unpublished_pages: "Some pages are still drafts — publish them first.",
    network_error: "Could not reach the server. Check your connection and try again.",
  };
  return known[error] ?? fallback;
}

function emptyBlock(kind: string): ContentBlock {
  const spec = SPEC_BY_KIND.get(kind);
  const block: ContentBlock = { kind };
  if (kind === "heading") block.level = 2;
  if (spec?.fields.some((f) => f.kind === "items")) block.items = [{ label: "", value: "" }];
  return block;
}

/* ------------------------------------------------------------------ */
/* Workspace                                                           */
/* ------------------------------------------------------------------ */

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

  const [activePageId, setActivePageId] = React.useState<string | null>(null);
  const [draftBlocks, setDraftBlocks] = React.useState<ContentBlock[]>([]);
  const [dirty, setDirty] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  const [createOpen, setCreateOpen] = React.useState(false);
  const [newTitle, setNewTitle] = React.useState("");
  const [createBusy, setCreateBusy] = React.useState(false);
  const [createError, setCreateError] = React.useState<string | null>(null);

  const [addBlockOpen, setAddBlockOpen] = React.useState(false);
  const [themeOpen, setThemeOpen] = React.useState(false);
  const [theme, setTheme] = React.useState<WebsiteTheme>({});
  const [themeBusy, setThemeBusy] = React.useState(false);
  const [publishBusy, setPublishBusy] = React.useState(false);
  const [showPreview, setShowPreview] = React.useState(true);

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
        const website = result.data.website;
        setState(website);
        setTheme(website.theme ?? {});
        setActivePageId((current) => {
          if (current && website.pages.some((p) => p.id === current)) return current;
          const home = website.pages.find((p) => p.isHome) ?? website.pages[0];
          return home?.id ?? null;
        });
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [clubId, reloadToken]);

  const pages = state?.pages ?? [];
  const activePage = pages.find((page) => page.id === activePageId) ?? null;

  // Load the selected page's draft into the editor.
  React.useEffect(() => {
    if (!activePage) {
      setDraftBlocks([]);
      setDirty(false);
      return;
    }
    setDraftBlocks(activePage.blocks ?? []);
    setDirty(false);
  }, [activePage?.id, activePage?.blocks]);

  const publishedCount = pages.filter((page) => page.published).length;
  const isLive = state?.publicationStatus === "published";

  /* ------------------------------ actions ------------------------------ */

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
    setActivePageId(result.data.pageId);
    refresh();
  }

  async function saveDraft() {
    if (!activePage || saving) return;
    setSaving(true);
    setError(null);
    const result = await websiteApi.savePage(clubId, activePage.id, { blocks: draftBlocks });
    setSaving(false);
    if (!result.ok) {
      setError(message(result.error, "The draft could not be saved."));
      return;
    }
    setDirty(false);
    setNotice("Draft saved.");
    refresh();
  }

  async function publishPage(page: WebsitePage, published: boolean) {
    setError(null);
    const result = await websiteApi.setPublished(clubId, page.id, published);
    if (!result.ok) {
      setError(message(result.error, "That page could not be published."));
      return;
    }
    setNotice(published ? `“${page.title}” is published.` : `“${page.title}” is now a draft.`);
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

  async function updatePage(page: WebsitePage, input: Parameters<typeof websiteApi.updatePage>[2]) {
    setError(null);
    const result = await websiteApi.updatePage(clubId, page.id, input);
    if (!result.ok) {
      setError(message(result.error, "That change could not be saved."));
      return;
    }
    refresh();
  }

  async function duplicatePage(page: WebsitePage) {
    setError(null);
    const result = await websiteApi.duplicatePage(clubId, page.id);
    if (!result.ok) {
      setError(message(result.error, "That page could not be duplicated."));
      return;
    }
    setActivePageId(result.data.pageId);
    setNotice("Page duplicated as a draft.");
    refresh();
  }

  async function removePage(page: WebsitePage) {
    setError(null);
    const result = await websiteApi.deletePage(clubId, page.id);
    if (!result.ok) {
      setError(message(result.error, "That page could not be deleted."));
      return;
    }
    setActivePageId(null);
    setNotice("Page deleted.");
    refresh();
  }

  async function saveTheme() {
    setThemeBusy(true);
    setError(null);
    const result = await websiteApi.saveTheme(clubId, theme);
    setThemeBusy(false);
    if (!result.ok) {
      setError(message(result.error, "The theme could not be saved."));
      return;
    }
    setThemeOpen(false);
    setNotice("Theme saved.");
    refresh();
  }

  /* ------------------------------ blocks ------------------------------ */

  function updateBlock(index: number, patch: Partial<ContentBlock>) {
    setDraftBlocks((prev) => prev.map((block, i) => (i === index ? { ...block, ...patch } : block)));
    setDirty(true);
  }

  function moveBlock(index: number, direction: -1 | 1) {
    setDraftBlocks((prev) => {
      const next = [...prev];
      const target = index + direction;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target]!, next[index]!];
      return next;
    });
    setDirty(true);
  }

  function removeBlock(index: number) {
    setDraftBlocks((prev) => prev.filter((_, i) => i !== index));
    setDirty(true);
  }

  function addBlock(kind: string) {
    setDraftBlocks((prev) => [...prev, emptyBlock(kind)]);
    setDirty(true);
    setAddBlockOpen(false);
  }

  /* ------------------------------ render ------------------------------ */

  if (loading && !state) {
    return (
      <div className="tb-page">
        <div className="tb-member-loading" role="status" aria-busy="true">
          Loading website…
        </div>
      </div>
    );
  }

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
          <Button variant="secondary" onClick={() => setShowPreview((v) => !v)}>
            <Eye size={18} aria-hidden="true" />
            {showPreview ? "Hide preview" : "Show preview"}
          </Button>
          {canManage && (
            <Button variant="secondary" onClick={() => setThemeOpen(true)}>
              <Palette size={18} aria-hidden="true" />
              Theme
            </Button>
          )}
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
      {notice && <Alert tone="success" title="Saved">{notice}</Alert>}

      <div className="tb-builder">
        {/* ------------------------- pages ------------------------- */}
        <Card>
          <div className="tb-cardhead">
            <div>
              <h2>Pages</h2>
              <p className="tb-dash-caption">
                {publishedCount} of {pages.length} published
              </p>
            </div>
          </div>
          {pages.length === 0 ? (
            <EmptyState
              title="No pages yet"
              description="Add a home page to start building your club website."
            />
          ) : (
            <ul className="tb-builder__pages">
              {pages.map((page, index) => (
                <li
                  key={page.id}
                  className={`tb-builder__page${page.id === activePageId ? " is-active" : ""}`}
                >
                  <button
                    type="button"
                    className="tb-builder__page-main"
                    onClick={() => setActivePageId(page.id)}
                  >
                    <span className="tb-builder__page-title">
                      {page.isHome && <Home size={14} aria-label="Home page" />}
                      {page.title}
                    </span>
                    <span className="tb-builder__page-meta">
                      /{page.slug} · {page.blocks.length} block
                      {page.blocks.length === 1 ? "" : "s"}
                    </span>
                  </button>
                  <Badge tone={page.published ? "mint" : "slate"}>
                    {page.published ? "published" : "draft"}
                  </Badge>
                  {canManage && (
                    <div className="tb-builder__page-actions">
                      <button
                        type="button"
                        title="Move up"
                        aria-label={`Move ${page.title} up`}
                        disabled={index === 0}
                        onClick={() => updatePage(page, { sortOrder: Math.max(0, page.sortOrder - 1) })}
                      >
                        <ArrowUp size={14} />
                      </button>
                      <button
                        type="button"
                        title="Move down"
                        aria-label={`Move ${page.title} down`}
                        disabled={index === pages.length - 1}
                        onClick={() => updatePage(page, { sortOrder: page.sortOrder + 1 })}
                      >
                        <ArrowDown size={14} />
                      </button>
                      <button
                        type="button"
                        title="Set as home page"
                        aria-label={`Set ${page.title} as home page`}
                        disabled={page.isHome}
                        onClick={() => updatePage(page, { isHome: true })}
                      >
                        <Home size={14} />
                      </button>
                      <button
                        type="button"
                        title={page.showInNav ? "Hide from navigation" : "Show in navigation"}
                        aria-label={`Toggle navigation for ${page.title}`}
                        onClick={() => updatePage(page, { showInNav: !page.showInNav })}
                      >
                        <LayoutTemplate size={14} />
                      </button>
                      <button
                        type="button"
                        title="Duplicate"
                        aria-label={`Duplicate ${page.title}`}
                        onClick={() => duplicatePage(page)}
                      >
                        <Copy size={14} />
                      </button>
                      <button
                        type="button"
                        title="Delete"
                        aria-label={`Delete ${page.title}`}
                        disabled={pages.length <= 1}
                        onClick={() => removePage(page)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* ------------------------- editor ------------------------- */}
        <Card>
          {!activePage ? (
            <EmptyState
              title="Select a page"
              description="Choose a page on the left to edit its content."
            />
          ) : (
            <>
              <div className="tb-cardhead">
                <div>
                  <h2>{activePage.title}</h2>
                  <p className="tb-dash-caption">
                    /{activePage.slug} · {draftBlocks.length} block
                    {draftBlocks.length === 1 ? "" : "s"}
                    {dirty ? " · unsaved changes" : ""}
                  </p>
                </div>
                <div className="tb-row" style={{ gap: "var(--d-space-sm)" }}>
                  {canPublish && (
                    <Button
                      variant="secondary"
                      onClick={() => publishPage(activePage, !activePage.published)}
                    >
                      {activePage.published ? "Unpublish" : "Publish page"}
                    </Button>
                  )}
                  {canManage && (
                    <Button onClick={saveDraft} loading={saving} disabled={!dirty}>
                      Save draft
                    </Button>
                  )}
                </div>
              </div>

              {draftBlocks.length === 0 ? (
                <EmptyState
                  title="This page is empty"
                  description="Add a block to start building the page."
                />
              ) : (
                <ol className="tb-builder__blocks">
                  {draftBlocks.map((block, index) => {
                    const spec = SPEC_BY_KIND.get(block.kind);
                    return (
                      <li key={index} className="tb-builder__block">
                        <div className="tb-builder__block-head">
                          <strong>{spec?.label ?? block.kind}</strong>
                          {canManage && (
                            <div className="tb-builder__block-actions">
                              <button
                                type="button"
                                aria-label="Move block up"
                                disabled={index === 0}
                                onClick={() => moveBlock(index, -1)}
                              >
                                <ArrowUp size={14} />
                              </button>
                              <button
                                type="button"
                                aria-label="Move block down"
                                disabled={index === draftBlocks.length - 1}
                                onClick={() => moveBlock(index, 1)}
                              >
                                <ArrowDown size={14} />
                              </button>
                              <button
                                type="button"
                                aria-label="Remove block"
                                onClick={() => removeBlock(index)}
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          )}
                        </div>
                        {spec && spec.fields.length > 0 ? (
                          <div className="tb-builder__fields">
                            {spec.fields.map((field) => (
                              <BlockField
                                key={String(field.key)}
                                field={field}
                                block={block}
                                disabled={!canManage}
                                onChange={(value) => updateBlock(index, value)}
                              />
                            ))}
                          </div>
                        ) : (
                          <p className="tb-auth__help">
                            {spec?.description ?? "This block renders live club data."}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ol>
              )}

              {canManage && (
                <Button variant="secondary" onClick={() => setAddBlockOpen(true)}>
                  <Plus size={18} aria-hidden="true" />
                  Add block
                </Button>
              )}
            </>
          )}
        </Card>

        {/* ------------------------- preview ------------------------- */}
        {showPreview && (
          <Card>
            <div className="tb-cardhead">
              <div>
                <h2>Preview</h2>
                <p className="tb-dash-caption">
                  Draft preview — the public sees published pages only
                </p>
              </div>
              {isLive && (
                <a className="tb-link" href={`/${clubSlug}`} target="_blank" rel="noreferrer">
                  Open live site
                </a>
              )}
            </div>
            <SitePreview
              clubName={state ? clubSlug : ""}
              pages={pages}
              activePage={activePage}
              blocks={draftBlocks}
              theme={theme}
            />
          </Card>
        )}
      </div>

      {/* ------------------------- modals ------------------------- */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Add a page">
        <form onSubmit={createPage}>
          {createError && <Alert tone="danger" title="Could not create page">{createError}</Alert>}
          <TextInput
            label="Page title"
            id="new-page-title"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            required
          />
          <div className="tb-member-form__actions">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={createBusy} disabled={newTitle.trim().length < 2}>
              Add page
            </Button>
          </div>
        </form>
      </Modal>

      <Modal open={addBlockOpen} onClose={() => setAddBlockOpen(false)} title="Add a block">
        <div className="tb-builder__block-picker">
          {BLOCK_SPECS.map((spec) => (
            <button
              key={spec.kind}
              type="button"
              className="tb-builder__block-option"
              onClick={() => addBlock(spec.kind)}
            >
              <strong>{spec.label}</strong>
              <span>{spec.description}</span>
            </button>
          ))}
        </div>
      </Modal>

      <Modal open={themeOpen} onClose={() => setThemeOpen(false)} title="Site theme">
        <div className="tb-builder__fields">
          <TextInput
            label="Primary colour"
            id="theme-primary"
            placeholder="#0b3d2e"
            value={theme.primaryColour ?? ""}
            onChange={(e) => setTheme((t) => ({ ...t, primaryColour: e.target.value }))}
          />
          <TextInput
            label="Secondary colour"
            id="theme-secondary"
            placeholder="#f2c14e"
            value={theme.secondaryColour ?? ""}
            onChange={(e) => setTheme((t) => ({ ...t, secondaryColour: e.target.value }))}
          />
          <Select
            label="Font"
            id="theme-font"
            value={theme.fontFamily ?? "system"}
            options={[
              { value: "system", label: "System" },
              { value: "sans", label: "Sans serif" },
              { value: "serif", label: "Serif" },
              { value: "mono", label: "Monospace" },
            ]}
            onChange={(e) => setTheme((t) => ({ ...t, fontFamily: e.target.value }))}
          />
          <Select
            label="Page width"
            id="theme-width"
            value={theme.layoutWidth ?? "standard"}
            options={[
              { value: "narrow", label: "Narrow" },
              { value: "standard", label: "Standard" },
              { value: "wide", label: "Wide" },
            ]}
            onChange={(e) =>
              setTheme((t) => ({ ...t, layoutWidth: e.target.value as WebsiteTheme["layoutWidth"] }))
            }
          />
        </div>
        <div className="tb-member-form__actions">
          <Button type="button" variant="secondary" onClick={() => setThemeOpen(false)}>
            Cancel
          </Button>
          <Button type="button" onClick={saveTheme} loading={themeBusy}>
            Save theme
          </Button>
        </div>
      </Modal>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Field editor                                                        */
/* ------------------------------------------------------------------ */

function BlockField({
  field,
  block,
  disabled,
  onChange,
}: {
  field: BlockSpec["fields"][number];
  block: ContentBlock;
  disabled: boolean;
  onChange: (patch: Partial<ContentBlock>) => void;
}) {
  if (field.kind === "items") {
    const items = block.items ?? [];
    const setItem = (index: number, patch: Partial<BlockItem>) => {
      const next = items.map((item, i) => (i === index ? { ...item, ...patch } : item));
      onChange({ items: next });
    };
    return (
      <div className="tb-builder__items">
        <span className="tb-field__label">{field.label}</span>
        {items.map((item, index) => (
          <div className="tb-builder__item" key={index}>
            <TextInput
              label="Label"
              id={`item-label-${index}`}
              value={item.label ?? ""}
              disabled={disabled}
              onChange={(e) => setItem(index, { label: e.target.value })}
            />
            <TextInput
              label="Value / URL"
              id={`item-value-${index}`}
              value={item.value ?? item.url ?? ""}
              disabled={disabled}
              onChange={(e) =>
                setItem(index, /^https?:\/\//.test(e.target.value) || e.target.value.startsWith("/")
                  ? { url: e.target.value }
                  : { value: e.target.value })
              }
            />
            {!disabled && (
              <button
                type="button"
                aria-label="Remove item"
                onClick={() => onChange({ items: items.filter((_, i) => i !== index) })}
              >
                <Trash2 size={14} />
              </button>
            )}
          </div>
        ))}
        {!disabled && (
          <Button
            type="button"
            variant="secondary"
            onClick={() => onChange({ items: [...items, { label: "", value: "" }] })}
          >
            <Plus size={16} aria-hidden="true" />
            Add item
          </Button>
        )}
      </div>
    );
  }

  if (field.kind === "select") {
    const value = field.key === "level" ? String(block.level ?? 2) : String(block[field.key] ?? "");
    return (
      <Select
        label={field.label}
        id={`block-${String(field.key)}`}
        value={value}
        disabled={disabled}
        options={(field.options ?? []).map((option) => ({
          value: option,
          label: option === "2" ? "Large" : option === "3" ? "Small" : option,
        }))}
        onChange={(e) =>
          onChange(
            field.key === "level"
              ? { level: e.target.value === "3" ? 3 : 2 }
              : { [field.key]: e.target.value },
          )
        }
      />
    );
  }

  if (field.kind === "textarea") {
    return (
      <Textarea
        label={field.label}
        id={`block-${String(field.key)}`}
        value={String(block[field.key] ?? "")}
        disabled={disabled}
        rows={4}
        onChange={(e) => onChange({ [field.key]: e.target.value })}
      />
    );
  }

  return (
    <TextInput
      label={field.label}
      id={`block-${String(field.key)}`}
      value={String(block[field.key] ?? "")}
      disabled={disabled}
      placeholder={field.kind === "url" ? "https://…" : undefined}
      onChange={(e) => onChange({ [field.key]: e.target.value })}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Draft preview                                                       */
/* ------------------------------------------------------------------ */

function SitePreview({
  clubName,
  pages,
  activePage,
  blocks,
  theme,
}: {
  clubName: string;
  pages: WebsitePage[];
  activePage: WebsitePage | null;
  blocks: ContentBlock[];
  theme: WebsiteTheme;
}) {
  const navPages = pages.filter((page) => page.showInNav && page.published);
  const width =
    theme.layoutWidth === "narrow" ? "640px" : theme.layoutWidth === "wide" ? "1100px" : "860px";

  return (
    <div
      className="tb-builder__preview"
      style={{
        ["--tb-preview-accent" as string]: theme.primaryColour ?? "#0b3d2e",
        ["--tb-preview-secondary" as string]: theme.secondaryColour ?? "#f2c14e",
        maxWidth: width,
      }}
    >
      <header className="tb-builder__preview-head">
        <strong>{clubName || "Your club"}</strong>
        <nav>
          {navPages.map((page) => (
            <span key={page.id} className={page.id === activePage?.id ? "is-active" : ""}>
              {page.title}
            </span>
          ))}
        </nav>
      </header>
      <div className="tb-builder__preview-body">
        {!activePage ? (
          <p className="tb-auth__help">Select a page to preview it.</p>
        ) : blocks.length === 0 ? (
          <p className="tb-auth__help">This page has no content yet.</p>
        ) : (
          blocks.map((block, index) => <PreviewBlock key={index} block={block} />)
        )}
      </div>
    </div>
  );
}

function PreviewBlock({ block }: { block: ContentBlock }) {
  switch (block.kind) {
    case "hero":
      return (
        <div className="tb-builder__hero">
          <h2>{block.text || "Your headline"}</h2>
          {block.ctaLabel && <span className="tb-builder__cta">{block.ctaLabel}</span>}
        </div>
      );
    case "heading":
      return block.level === 3 ? <h4>{block.text}</h4> : <h3>{block.text}</h3>;
    case "paragraph":
      return <p>{block.text}</p>;
    case "image":
      return block.url ? (
        <figure>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={block.url} alt={block.alt ?? ""} />
          {block.caption && <figcaption>{block.caption}</figcaption>}
        </figure>
      ) : (
        <p className="tb-auth__help">
          <ImageIcon size={14} /> Image URL not set
        </p>
      );
    case "gallery":
      return (
        <div className="tb-builder__gallery">
          {(block.items ?? []).map((item, i) =>
            item.url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={i} src={item.url} alt={item.alt ?? ""} />
            ) : null,
          )}
        </div>
      );
    case "cta":
      return (
        <div className="tb-builder__cta-block">
          <p>{block.text}</p>
          {block.ctaLabel && <span className="tb-builder__cta">{block.ctaLabel}</span>}
        </div>
      );
    case "stats":
      return (
        <div className="tb-builder__stats">
          {(block.items ?? []).map((item, i) => (
            <div key={i}>
              <strong>{item.value}</strong>
              <span>{item.label}</span>
            </div>
          ))}
        </div>
      );
    case "sponsors":
      return (
        <div className="tb-builder__sponsors">
          {(block.items ?? []).map((item, i) => (
            <span key={i}>{item.label}</span>
          ))}
        </div>
      );
    case "social":
      return (
        <div className="tb-builder__social">
          {(block.items ?? []).map((item, i) => (
            <span key={i}>{item.label}</span>
          ))}
        </div>
      );
    case "teams":
      return <p className="tb-auth__help">Live teams list renders here.</p>;
    case "fixtures":
      return <p className="tb-auth__help">Live fixtures list renders here.</p>;
    case "contact":
      return <p className="tb-auth__help">Club contact details render here.</p>;
    case "enquiry":
      return (
        <div className="tb-builder__form">
          <strong>{block.text || "Get in touch"}</strong>
          <p className="tb-auth__help">Contact form renders here.</p>
        </div>
      );
    case "video":
      return block.url ? (
        <p className="tb-auth__help">
          <Globe size={14} /> Video: {block.url}
        </p>
      ) : null;
    case "divider":
      return <hr />;
    default:
      return null;
  }
}
