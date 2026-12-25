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
import { WebsiteImagePicker } from "./WebsiteImagePicker";
import { WebsiteNews } from "./WebsiteNews";
import { WebsiteDomains } from "./WebsiteDomains";
import { WebsiteEnquiries } from "./WebsiteEnquiries";
import "./website.css";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronRight,
  Copy,
  Eye,
  Globe,
  Home,
  Image as ImageIcon,
  LayoutTemplate,
  Mail,
  Newspaper,
  Palette,
  PanelTop,
  Plus,
  Rocket,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";

/* ------------------------------------------------------------------ */
/* Block catalogue                                                     */
/* ------------------------------------------------------------------ */

type FieldKind = "paragraphs" | "image" | "text" | "textarea" | "url" | "select" | "items";

interface BlockSpec {
  kind: string;
  label: string;
  description: string;
  fields: Array<{ key: keyof ContentBlock; label: string; kind: FieldKind; options?: string[] }>;
}

const BLOCK_SPECS: BlockSpec[] = [
  { kind: "feature", label: "Image & story", description: "A two-column image and text section.", fields: [
    { key: "caption", label: "Eyebrow", kind: "text" }, { key: "text", label: "Heading", kind: "text" },
    { key: "url", label: "Image", kind: "image" }, { key: "alt", label: "Image description", kind: "text" },
    { key: "items", label: "Story", kind: "paragraphs" },
    { key: "align", label: "Image position", kind: "select", options: ["left", "right"] },
    { key: "ctaLabel", label: "Link label", kind: "text" }, { key: "ctaUrl", label: "Link destination", kind: "url" },
  ] },
  {
    kind: "hero",
    label: "Hero banner",
    description: "Large opening banner with a headline and button.",
    fields: [
      { key: "text", label: "Headline", kind: "text" },
      { key: "caption", label: "Introduction", kind: "textarea" },
      { key: "ctaLabel", label: "Button label", kind: "text" },
      { key: "ctaUrl", label: "Button link", kind: "url" },
      { key: "url", label: "Background image", kind: "image" },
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
      { key: "url", label: "Image", kind: "image" },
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
    kind: "news",
    label: "Club news",
    description: "Headlines from published news articles.",
    fields: [],
  },
  {
    kind: "results",
    label: "Recent results",
    description: "Scores from the club’s completed fixtures.",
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

const THEME_COLOUR_PRESETS = [
  "#000000", "#555555", "#808080", "#aaaaaa", "#cccccc", "#eeeeee", "#ffffff",
  "#ff3038", "#ff5a5f", "#ff62b7", "#d99bea", "#c25bdd", "#8a4fff", "#5d16e8",
  "#0797ad", "#08b9d5", "#51d6d8", "#37adee", "#4d6cf5", "#0952ae", "#2110ad",
  "#00bf63", "#7bd957", "#b7ff66", "#ffdd55", "#ffb74f", "#ff914d", "#ff6b1a",
];

function normaliseThemeColour(value: string | undefined, fallback: string): string {
  const candidate = (value ?? "").trim();
  if (/^#[0-9a-fA-F]{6}$/.test(candidate)) return candidate;
  if (/^#[0-9a-fA-F]{3}$/.test(candidate)) {
    return `#${candidate.slice(1).split("").map((character) => `${character}${character}`).join("")}`;
  }
  return fallback;
}

function ThemeColourControl({
  id,
  label,
  value,
  fallback,
  disabled = false,
  onChange,
}: {
  id: string;
  label: string;
  value?: string;
  fallback: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  const [draft, setDraft] = React.useState(normaliseThemeColour(value, fallback));
  React.useEffect(() => {
    setDraft(normaliseThemeColour(value, fallback));
  }, [value, fallback]);

  function commit(next: string) {
    const colour = normaliseThemeColour(next, fallback);
    setDraft(colour);
    onChange(colour);
  }

  return (
    <div className="tb-builder__colour-control">
      <div className="tb-builder__colour-head">
        <label htmlFor={`${id}-hex`}>{label}</label>
        <span>{normaliseThemeColour(draft, fallback).toUpperCase()}</span>
      </div>
      <div className="tb-builder__colour-input-row">
        <input
          id={`${id}-picker`}
          className="tb-builder__colour-picker"
          type="color"
          value={normaliseThemeColour(draft, fallback)}
          aria-label={`Choose ${label.toLowerCase()}`}
          disabled={disabled}
          onChange={(event) => commit(event.target.value)}
        />
        <input
          id={`${id}-hex`}
          className="tb-builder__colour-hex"
          type="text"
          inputMode="text"
          value={draft}
          aria-label={`${label} hex value`}
          pattern="^#[0-9a-fA-F]{6}$"
          maxLength={7}
          disabled={disabled}
          onChange={(event) => {
            const next = event.target.value;
            setDraft(next);
            if (/^#[0-9a-fA-F]{6}$/.test(next)) onChange(next);
          }}
          onBlur={() => commit(draft)}
        />
      </div>
      <div className="tb-builder__colour-presets" role="group" aria-label={`${label} presets`}>
        {THEME_COLOUR_PRESETS.map((preset) => (
          <button
            key={preset}
            type="button"
            className="tb-builder__colour-swatch"
            style={{ backgroundColor: preset }}
            aria-label={`Use ${preset} for ${label.toLowerCase()}`}
            aria-pressed={normaliseThemeColour(draft, fallback).toLowerCase() === preset.toLowerCase()}
            title={preset}
            disabled={disabled}
            onClick={() => commit(preset)}
          />
        ))}
      </div>
    </div>
  );
}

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
    home_unpublished: "Publish your homepage before launching the site.",
    invalid_template: "That template is no longer available.",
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
  clubName,
  focus,
  templates,
}: {
  clubId: string;
  permissions: string[];
  clubSlug: string;
  clubName: string;
  focus?: "design" | "content";
  templates: Array<{ key: string; name: string; description: string; pages: string[] }>;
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

  const [renamePage, setRenamePage] = React.useState<WebsitePage | null>(null);
  const [renameTitle, setRenameTitle] = React.useState("");
  const [renameBusy, setRenameBusy] = React.useState(false);
  const [renameError, setRenameError] = React.useState<string | null>(null);
  const [templatesOpen, setTemplatesOpen] = React.useState(false);
  const [templateBusy, setTemplateBusy] = React.useState<string | null>(null);
  const [templateError, setTemplateError] = React.useState<string | null>(null);
  const [newsOpen, setNewsOpen] = React.useState(false);
  const [domainsOpen, setDomainsOpen] = React.useState(false);
  const [enquiriesOpen, setEnquiriesOpen] = React.useState(false);
  const [publishingPage, setPublishingPage] = React.useState(false);
  const [addBlockOpen, setAddBlockOpen] = React.useState(false);
  const [themeOpen, setThemeOpen] = React.useState(false);
  const [theme, setTheme] = React.useState<WebsiteTheme>({});
  const [themeBusy, setThemeBusy] = React.useState(false);
  const [offlineOpen, setOfflineOpen] = React.useState(false);
  const [publishBusy, setPublishBusy] = React.useState(false);
  const [selectedBlock, setSelectedBlock] = React.useState<number>(0);
  const [draggedBlock, setDraggedBlock] = React.useState<number | null>(null);
  const [previewWidth, setPreviewWidth] = React.useState("desktop");
  const [showPreview, setShowPreview] = React.useState(true);
  const [designSection, setDesignSection] = React.useState<"colours" | "header">("colours");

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
    setSelectedBlock(0);
    setDraftBlocks(activePage.blocks ?? []);
    setDirty(false);
  }, [activePage?.id, activePage?.blocks]);

  const publishedCount = pages.filter((page) => page.published).length;
  const isLive = state?.publicationStatus === "published";

  /* ------------------------------ actions ------------------------------ */

  async function applyTemplate(templateKey: string) {
    if (templateBusy) return;
    setTemplateBusy(templateKey);
    setTemplateError(null);
    setError(null);
    const result = await websiteApi.applyTemplate(clubId, templateKey);
    setTemplateBusy(null);
    if (!result.ok) {
      setTemplateError(message(result.error, "The template could not be applied."));
      return;
    }
    setTemplatesOpen(false);
    const { created, skipped, firstPageId } = result.data;
    setNotice(created
      ? `Added ${created} draft ${created === 1 ? "page" : "pages"}.${skipped ? ` Kept ${skipped} existing ${skipped === 1 ? "page" : "pages"}.` : ""}`
      : "Your site already has the pages from this template.");
    if (firstPageId) {
      setActivePageId(firstPageId);
      refresh();
    }
  }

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
    setPublishingPage(true);
    const result = await websiteApi.setPublished(clubId, page.id, published);
    setPublishingPage(false);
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

  async function unpublishSite() {
    setPublishBusy(true);
    setError(null);
    setNotice(null);
    const result = await websiteApi.unpublishSite(clubId);
    setPublishBusy(false);
    setOfflineOpen(false);
    if (!result.ok) {
      setError(message(result.error, "Could not take the site offline."));
      return;
    }
    setNotice("Your website is offline.");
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

  async function rename(event: React.FormEvent) {
    event.preventDefault();
    if (!renamePage || renameBusy) return;
    setRenameBusy(true);
    setRenameError(null);
    const result = await websiteApi.updatePage(clubId, renamePage.id, {
      title: renameTitle.trim(),
      slug: renamePage.slug,
    });
    setRenameBusy(false);
    if (!result.ok) {
      setRenameError(message(result.error, "The page could not be renamed."));
      return;
    }
    setRenamePage(null);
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
    setSelectedBlock(draftBlocks.length);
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
    <div className="tb-page tb-webmaster">
      <div className="tb-page__head">
        <div>
          <span className="tb-webmaster__context">{clubName} / Website management</span>
          <div className="tb-row tb-webmaster__title">
            <h1>{focus === "design" ? "Design" : focus === "content" ? "Site content" : "Website Builder"}</h1>
            <Badge tone={isLive ? "mint" : "slate"}>{isLive ? "LIVE" : state?.publicationStatus === "unpublished" ? "OFFLINE" : "DRAFT"}</Badge>
          </div>
          <p>
            {focus === "design"
              ? "Set your club colours, typography and public website appearance."
              : focus === "content"
                ? "Create pages, news and media, then publish updates to your public website."
                : "Edit club pages, organise media and publish updates to your public website."}
          </p>
        </div>
        <div className="tb-dash-toolbar">
          {isLive && <a className="tb-dash-select" href={`/${clubSlug}`} target="_blank" rel="noreferrer">Open live site</a>}
          <Button variant="secondary" onClick={() => setShowPreview((v) => !v)}>
            <Eye size={18} aria-hidden="true" />
            {showPreview ? "Hide preview" : "Show preview"}
          </Button>
          {canManage && (
            <Button variant="secondary" disabled={dirty} onClick={() => setCreateOpen(true)}>
              <Plus size={18} aria-hidden="true" />
              Add Page
            </Button>
          )}
          {canPublish && isLive && (
            <Button variant="secondary" disabled={dirty} onClick={() => setOfflineOpen(true)}>
              Take site offline
            </Button>
          )}
          {canPublish && !isLive && (
            <Button onClick={publishSite} loading={publishBusy} disabled={dirty || pages.length === 0}>
              <Rocket size={20} aria-hidden="true" />
              Launch site
            </Button>
          )}
        </div>
      </div>

      {canManage && focus !== "design" && (
        <div className="tb-webmaster__tools" role="group" aria-label="Website tools">
          <WebsiteImagePicker clubId={clubId} />
          <Button variant="secondary" onClick={() => setDomainsOpen(true)}><Globe size={17} aria-hidden /> Website addresses</Button>
            {canManage && (
              <Button variant="secondary" onClick={() => setNewsOpen(true)}>
                <Newspaper size={17} aria-hidden /> News
              </Button>
            )}
            {canManage && (
              <Button variant="secondary" onClick={() => setEnquiriesOpen(true)}>
                <Mail size={17} aria-hidden /> Enquiries
              </Button>
            )}
            {canManage && (
              <Button variant="secondary" disabled={dirty} onClick={() => {
                setTemplateError(null);
                setTemplatesOpen(true);
              }}>
                <LayoutTemplate size={18} aria-hidden="true" />
                Templates
              </Button>
            )}
            {canManage && (
              <Button variant="secondary" disabled={dirty} onClick={() => setThemeOpen(true)}>
                <Palette size={18} aria-hidden="true" />
                Appearance
              </Button>
            )}
        </div>
      )}

      {error && <Alert tone="warning" title="Website">{error}</Alert>}
      {notice && <Alert tone="success" title="Saved">{notice}</Alert>}

      {focus === "design" ? (
        <DesignStudio
          clubName={clubName}
          logoUrl={state?.logoUrl ?? null}
          pages={pages}
          activePage={activePage}
          blocks={draftBlocks}
          theme={theme}
          canManage={canManage}
          themeBusy={themeBusy}
          designSection={designSection}
          onSectionChange={setDesignSection}
          onThemeChange={setTheme}
          onSave={saveTheme}
          showPreview={showPreview}
          previewWidth={previewWidth}
          onPreviewWidth={setPreviewWidth}
          onTogglePreview={() => setShowPreview((current) => !current)}
        />
      ) : (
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
              description="Use a template to add editable starter pages, or add a blank page."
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
                    disabled={dirty && page.id !== activePageId}
                    onClick={() => setActivePageId(page.id)}
                  >
                    <span className="tb-builder__page-title">
                      {page.isHome && <Home size={14} aria-label="Home page" />}
                      {page.title}
                    </span>
                    <span className="tb-builder__page-meta">
                      {page.isHome ? `/${clubSlug}` : `/${clubSlug}/${page.slug}`} · {page.blocks.length} block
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
                        disabled={dirty || index === 0}
                        onClick={() => updatePage(page, { move: "up" })}
                      >
                        <ArrowUp size={14} />
                      </button>
                      <button
                        type="button"
                        title="Move down"
                        aria-label={`Move ${page.title} down`}
                        disabled={dirty || index === pages.length - 1}
                        onClick={() => updatePage(page, { move: "down" })}
                      >
                        <ArrowDown size={14} />
                      </button>
                      <button
                        type="button"
                        title="Set as home page"
                        aria-label={`Set ${page.title} as home page`}
                        disabled={dirty || page.isHome}
                        onClick={() => updatePage(page, { isHome: true })}
                      >
                        <Home size={14} />
                      </button>
                      <button
                        type="button"
                        title={page.showInNav ? "Hide from navigation" : "Show in navigation"}
                        aria-label={`Toggle navigation for ${page.title}`}
                        disabled={dirty}
                        onClick={() => updatePage(page, { showInNav: !page.showInNav })}
                      >
                        <LayoutTemplate size={14} />
                      </button>
                      <button
                        type="button"
                        title="Duplicate"
                        aria-label={`Duplicate ${page.title}`}
                        disabled={dirty}
                        onClick={() => duplicatePage(page)}
                      >
                        <Copy size={14} />
                      </button>
                      <button
                        type="button"
                        title="Delete"
                        aria-label={`Delete ${page.title}`}
                        disabled={dirty || pages.length <= 1}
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
                    {activePage.isHome ? `/${clubSlug}` : `/${clubSlug}/${activePage.slug}`} · {draftBlocks.length} block
                    {draftBlocks.length === 1 ? "" : "s"}
                    {dirty ? " · unsaved changes" : ""}
                  </p>
                </div>
                <div className="tb-row" style={{ gap: "var(--d-space-sm)" }}>
                  {canManage && (
                    <Button variant="secondary" disabled={dirty} onClick={() => {
                      setRenameError(null);
                      setRenameTitle(activePage.title);
                      setRenamePage(activePage);
                    }}>
                      Rename
                    </Button>
                  )}
                  {dirty && (
                    <Button variant="secondary" disabled={saving} onClick={() => {
                      setSelectedBlock(0);
                      setDraftBlocks(activePage.blocks);
                      setDirty(false);
                    }}>
                      Discard changes
                    </Button>
                  )}
                  {canPublish && (
                    <Button
                      variant="secondary"
                      loading={publishingPage}
                      disabled={dirty}
                      onClick={() => publishPage(activePage, true)}
                    >
                      {activePage.published ? "Publish updates" : "Publish page"}
                    </Button>
                  )}
                  {canPublish && activePage.published && (
                    <Button
                      variant="secondary"
                      disabled={dirty || publishingPage}
                      onClick={() => publishPage(activePage, false)}
                    >
                      Unpublish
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
                      <li key={index} className={`tb-builder__block${selectedBlock === index ? " is-selected" : ""}`}
                        draggable={canManage && !saving}
                        onDragStart={(event) => { setDraggedBlock(index); event.dataTransfer.effectAllowed = "move"; }}
                        onDragOver={event => event.preventDefault()}
                        onDrop={event => { event.preventDefault(); if (draggedBlock === null || saving || !canManage) return; const next = [...draftBlocks]; const [moved] = next.splice(draggedBlock, 1); if (!moved) return; next.splice(index, 0, moved); setDraftBlocks(next); setSelectedBlock(index); setDirty(true); setDraggedBlock(null); }}
                        onDragEnd={() => setDraggedBlock(null)}>

                        <div className="tb-builder__block-head">
                          <button type="button" className="tb-builder__select-section" aria-expanded={selectedBlock === index} onClick={() => setSelectedBlock(index)}><span>{String(index + 1).padStart(2, "0")}</span><strong>{spec?.label ?? block.kind}</strong></button>
                          {canManage && (
                            <div className="tb-builder__block-actions">
                              <button
                                type="button"
                                aria-label="Move block up"
                                disabled={saving || index === 0}
                                onClick={() => moveBlock(index, -1)}
                              >
                                <ArrowUp size={14} />
                              </button>
                              <button
                                type="button"
                                aria-label="Move block down"
                                disabled={saving || index === draftBlocks.length - 1}
                                onClick={() => moveBlock(index, 1)}
                              >
                                <ArrowDown size={14} />
                              </button>
                              <button
                                type="button"
                                aria-label="Remove block"
                                disabled={saving}
                                onClick={() => removeBlock(index)}
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          )}
                        </div>
                        {selectedBlock === index && (spec && spec.fields.length > 0 ? (
                          <div className="tb-builder__fields">
                            {spec.fields.map((field) => (
                              <BlockField
                                key={String(field.key)}
                                clubId={clubId}
                                field={field}
                                block={block}
                                disabled={!canManage || saving}
                                onChange={(value) => updateBlock(index, value)}
                              />
                            ))}
                          </div>
                        ) : (
                          <p className="tb-auth__help">
                            {spec?.description ?? "This block renders live club data."}
                          </p>
                        ))}
                      </li>
                    );
                  })}
                </ol>
              )}

              {canManage && (
                <Button variant="secondary" disabled={saving} onClick={() => setAddBlockOpen(true)}>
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
                <h2>Design canvas</h2>
                <div className="tb-builder__devices" role="group" aria-label="Preview size">{["desktop", "tablet", "mobile"].map(size => <button type="button" key={size} aria-pressed={previewWidth === size} onClick={() => setPreviewWidth(size)}>{size}</button>)}</div>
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
              clubName={clubName}
              pages={pages}
              activePage={activePage}
              blocks={draftBlocks}
              theme={theme}
              selectedBlock={selectedBlock}
              onSelectBlock={setSelectedBlock}
              previewWidth={previewWidth}
            />
          </Card>
        )}
      </div>
      )}

      {/* ------------------------- modals ------------------------- */}
      <Modal
        open={offlineOpen}
        onClose={() => { if (!publishBusy) setOfflineOpen(false); }}
        title="Take the club website offline?"
      >
        <p>Visitors will lose access until you launch it again. Your pages and articles will still be in the builder.</p>
        <div className="tb-member-form__actions">
          <Button variant="secondary" disabled={publishBusy} onClick={() => setOfflineOpen(false)}>Cancel</Button>
          <Button loading={publishBusy} onClick={() => void unpublishSite()}>Take site offline</Button>
        </div>
      </Modal>
      <Modal
        open={templatesOpen}
        onClose={() => { if (!templateBusy) setTemplatesOpen(false); }}
        title="Website templates"
      >
        {templateError && <Alert tone="danger" title="Template unavailable">{templateError}</Alert>}
        <p className="tb-dash-caption">Add editable draft pages. Existing pages keep their content.</p>
        <ul className="tb-builder__templates">
          {templates.map((template) => (
            <li key={template.key}>
              <strong>{template.name}</strong>
              <p>{template.description}</p>
              <p className="tb-dash-caption">{template.pages.join(" · ")}</p>
              <Button
                variant="secondary"
                loading={templateBusy === template.key}
                disabled={templateBusy !== null}
                onClick={() => void applyTemplate(template.key)}
              >
                Use {template.name.toLowerCase()}
              </Button>
            </li>
          ))}
        </ul>
      </Modal>
      {newsOpen && (
        <WebsiteNews clubId={clubId} clubSlug={clubSlug} canPublish={canPublish} siteLive={isLive} onClose={() => setNewsOpen(false)} />
      )}
      {domainsOpen && <WebsiteDomains clubId={clubId} onClose={() => setDomainsOpen(false)} />}
      {enquiriesOpen && (
        <WebsiteEnquiries clubId={clubId} onClose={() => setEnquiriesOpen(false)} />
      )}

      <Modal open={renamePage !== null} onClose={() => { if (!renameBusy) setRenamePage(null); }} title="Rename page">
        <form onSubmit={rename}>
          {renamePage?.published && isLive && (
            <p className="tb-dash-caption">The title updates immediately. The public link stays the same.</p>
          )}
          {renameError && <Alert tone="danger" title="Could not rename page">{renameError}</Alert>}
          <TextInput id="rename-page-title" label="Page title" value={renameTitle} required maxLength={200} onChange={(event) => setRenameTitle(event.target.value)} />
          <div className="tb-member-form__actions">
            <Button variant="secondary" type="button" disabled={renameBusy} onClick={() => setRenamePage(null)}>Cancel</Button>
            <Button type="submit" loading={renameBusy} disabled={!renameTitle.trim()}>Save title</Button>
          </div>
        </form>
      </Modal>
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

      <Modal open={addBlockOpen} onClose={() => setAddBlockOpen(false)} title="Add a section">
        <p className="tb-dash-caption">Start with a section preset, or choose an individual element.</p>
        <div className="tb-builder__block-options">{[
          { name: "Match centre", blocks: [{kind:"heading",text:"Around the grounds"},{kind:"fixtures"},{kind:"heading",text:"Latest results"},{kind:"results"}] },
          { name: "Club story", blocks: [{kind:"feature",caption:"Our club",text:"A shared love of the game",items:[{value:"Add your club’s story here."}],ctaLabel:"Get in touch",ctaUrl:"#contact"}] },
          { name: "Join the club", blocks: [{kind:"cta",text:"Your next chapter starts at the club.",ctaLabel:"Ask about joining",ctaUrl:"#join"}] }
        ].map(preset => <button type="button" className="tb-builder__block-option" key={preset.name} onClick={() => { setSelectedBlock(draftBlocks.length); setDraftBlocks(prev => [...prev,...preset.blocks]); setDirty(true); setAddBlockOpen(false); }}><strong>{preset.name}</strong><span>Insert section preset</span></button>)}</div>
        <h3>Individual elements</h3>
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
          <div className="tb-builder__theme-colours">
            <ThemeColourControl
              id="theme-primary"
              label="Primary colour"
              fallback="#0b3d2e"
              value={theme.primaryColour}
              onChange={(colour) => setTheme((current) => ({ ...current, primaryColour: colour }))}
            />
            <ThemeColourControl
              id="theme-secondary"
              label="Secondary colour"
              fallback="#f2c14e"
              value={theme.secondaryColour}
              onChange={(colour) => setTheme((current) => ({ ...current, secondaryColour: colour }))}
            />
            <ThemeColourControl
              id="theme-accent"
              label="Accent colour"
              fallback="#29d9b2"
              value={theme.accentColour}
              onChange={(colour) => setTheme((current) => ({ ...current, accentColour: colour }))}
            />
          </div>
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
  clubId,
  field,
  block,
  disabled,
  onChange,
}: {
  clubId: string;
  field: BlockSpec["fields"][number];
  block: ContentBlock;
  disabled: boolean;
  onChange: (patch: Partial<ContentBlock>) => void;
}) {
  if (field.kind === "paragraphs") {
    return <Textarea id="feature-story" label="Story" rows={6} value={(block.items ?? []).map(item => item.value ?? "").join("\n\n")} disabled={disabled} onChange={event => onChange({ items: event.target.value.split("\n\n").map(value => ({ value })) })} />;
  }
  if (field.kind === "image") {
    return <WebsiteImagePicker clubId={clubId} label={field.label}
      value={String(block[field.key] ?? "")} disabled={disabled}
      onChange={(url) => onChange({ [field.key]: url })} />;
  }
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
  logoUrl,
  pages,
  activePage,
  blocks,
  theme, selectedBlock, onSelectBlock, previewWidth,
}: {
  selectedBlock: number; onSelectBlock: (index: number) => void; previewWidth: string;
  clubName: string;
  logoUrl?: string | null;
  pages: WebsitePage[];
  activePage: WebsitePage | null;
  blocks: ContentBlock[];
  theme: WebsiteTheme;
}) {
  const navPages = pages.filter((page) => page.showInNav && page.published);
  const width =
    theme.layoutWidth === "narrow" ? "640px" : theme.layoutWidth === "wide" ? "1100px" : "860px";
  const headerTitle = theme.headerTitle?.trim() || clubName || "Your club";
  const headerStyle = theme.headerStyle ?? "classic";
  const headerAlignment = theme.headerAlignment ?? "left";
  const logoShape = theme.headerLogoShape ?? "rounded";

  return (
    <div
      className="tb-builder__preview"
      style={{
        ["--tb-preview-accent" as string]: theme.primaryColour ?? "#0b3d2e",
        ["--tb-preview-secondary" as string]: theme.secondaryColour ?? "#f2c14e",
        ["--tb-preview-header-bg" as string]: theme.headerBackgroundColour ?? theme.primaryColour ?? "#0b3d2e",
        ["--tb-preview-header-text" as string]: theme.headerTextColour ?? "#ffffff",
        maxWidth: previewWidth === "mobile" ? "375px" : previewWidth === "tablet" ? "768px" : width,
      }}
    >
      {theme.headerShowUtility !== false && <div className="tb-builder__preview-utility">Club website <span>Member login</span></div>}
      <header className={`tb-builder__preview-head tb-builder__preview-head--${headerStyle} tb-builder__preview-head--${headerAlignment}`}>
        <div className="tb-builder__preview-brand">
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoUrl} alt="" className={`tb-builder__preview-logo tb-builder__preview-logo--${logoShape}`} />
          ) : (
            <span className={`tb-builder__preview-logo tb-builder__preview-logo--${logoShape}`} aria-hidden="true">
              {headerTitle.trim().charAt(0).toUpperCase()}
            </span>
          )}
          <div>
            <strong>{headerTitle}</strong>
            {theme.headerTagline && <small>{theme.headerTagline}</small>}
          </div>
        </div>
        {theme.headerShowJoin !== false && <span className="tb-builder__preview-join">Join the club</span>}
        {theme.headerShowNavigation !== false && (
          <nav>
            {navPages.map((page) => (
              <span key={page.id} className={page.id === activePage?.id ? "is-active" : ""}>
                {page.title}
              </span>
            ))}
          </nav>
        )}
      </header>
      <div className="tb-builder__preview-body">
        {!activePage ? (
          <p className="tb-auth__help">Select a page to preview it.</p>
        ) : blocks.length === 0 ? (
          <p className="tb-auth__help">This page has no content yet.</p>
        ) : (
          blocks.map((block, index) => <div key={index} role="button" tabIndex={0} aria-label={`Edit section ${index + 1}: ${SPEC_BY_KIND.get(block.kind)?.label ?? block.kind}`} aria-pressed={selectedBlock === index} className={`tb-builder__canvas-section${selectedBlock === index ? " is-selected" : ""}`} onClick={() => onSelectBlock(index)} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onSelectBlock(index); } }}><PreviewBlock block={block}/></div>)
        )}
      </div>
    </div>
  );
}

function DesignStudio({
  clubName,
  logoUrl,
  pages,
  activePage,
  blocks,
  theme,
  canManage,
  themeBusy,
  designSection,
  onSectionChange,
  onThemeChange,
  onSave,
  showPreview,
  previewWidth,
  onPreviewWidth,
  onTogglePreview,
}: {
  clubName: string;
  logoUrl: string | null;
  pages: WebsitePage[];
  activePage: WebsitePage | null;
  blocks: ContentBlock[];
  theme: WebsiteTheme;
  canManage: boolean;
  themeBusy: boolean;
  designSection: "colours" | "header";
  onSectionChange: (section: "colours" | "header") => void;
  onThemeChange: React.Dispatch<React.SetStateAction<WebsiteTheme>>;
  onSave: () => void;
  showPreview: boolean;
  previewWidth: string;
  onPreviewWidth: (width: string) => void;
  onTogglePreview: () => void;
}) {
  const disabled = !canManage || themeBusy;
  const sections = [
    { id: "colours" as const, label: "Colours", description: "Primary, secondary and accent colours.", icon: Palette },
    { id: "header" as const, label: "Header", description: "Logo, title, navigation and calls to action.", icon: PanelTop },
  ];
  const heading = designSection === "colours" ? "Colours" : "Header";
  const description = designSection === "colours"
    ? "Choose the colours that shape your public club website."
    : "Customise the masthead visitors see on every page."
  ;

  return (
    <div className="tb-design-studio">
      <aside className="tb-design-studio__rail" aria-label="Design sections">
        <div className="tb-design-studio__rail-head">
          <Palette size={21} aria-hidden="true" />
          <div>
            <strong>Design</strong>
            <span>Public site appearance</span>
          </div>
        </div>
        <nav>
          {sections.map((section) => {
            const Icon = section.icon;
            return (
              <button
                key={section.id}
                type="button"
                className={designSection === section.id ? "is-active" : ""}
                aria-current={designSection === section.id ? "page" : undefined}
                onClick={() => onSectionChange(section.id)}
              >
                <Icon size={18} aria-hidden="true" />
                <span><strong>{section.label}</strong><small>{section.description}</small></span>
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            );
          })}
        </nav>
        <div className="tb-design-studio__rail-note">
          <SlidersHorizontal size={16} aria-hidden="true" />
          <span>Changes stay in draft until you launch or publish the site.</span>
        </div>
      </aside>

      <section className="tb-design-studio__panel" aria-labelledby="design-panel-title">
        <div className="tb-design-studio__panel-head">
          <div>
            <span className="tb-design-studio__eyebrow">{clubName} / Website design</span>
            <h2 id="design-panel-title">{heading}</h2>
            <p>{description}</p>
          </div>
          <Button onClick={onSave} loading={themeBusy} disabled={disabled}>
            <Check size={17} aria-hidden="true" /> Save design
          </Button>
        </div>

        {designSection === "colours" ? (
          <div className="tb-design-studio__section-body">
            <div className="tb-design-studio__colour-grid">
              <ThemeColourControl
                id="design-primary"
                label="Primary colour"
                fallback="#0b3d2e"
                value={theme.primaryColour}
                disabled={disabled}
                onChange={(colour) => onThemeChange((current) => ({ ...current, primaryColour: colour }))}
              />
              <ThemeColourControl
                id="design-secondary"
                label="Secondary colour"
                fallback="#f2c14e"
                value={theme.secondaryColour}
                disabled={disabled}
                onChange={(colour) => onThemeChange((current) => ({ ...current, secondaryColour: colour }))}
              />
              <ThemeColourControl
                id="design-accent"
                label="Accent colour"
                fallback="#29d9b2"
                value={theme.accentColour}
                disabled={disabled}
                onChange={(colour) => onThemeChange((current) => ({ ...current, accentColour: colour }))}
              />
            </div>
            <div className="tb-design-studio__guidance">
              <strong>How colours are used</strong>
              <p>Primary drives the header and key brand surfaces. Secondary is used for calls to action. Accent highlights active links, borders and matchday details.</p>
              <p className="tb-dash-caption">Choose a swatch, use the colour picker, or enter a six-digit hex value. Every colour updates the preview immediately.</p>
            </div>
          </div>
        ) : (
          <div className="tb-design-studio__section-body">
            <div className="tb-design-studio__field-grid">
              <Select
                id="design-header-style"
                label="Header style"
                value={theme.headerStyle ?? "classic"}
                disabled={disabled}
                options={[{ value: "classic", label: "Classic masthead" }, { value: "compact", label: "Compact bar" }, { value: "minimal", label: "Minimal" }]}
                onChange={(event) => onThemeChange((current) => ({ ...current, headerStyle: event.target.value as WebsiteTheme["headerStyle"] }))}
              />
              <Select
                id="design-header-alignment"
                label="Header alignment"
                value={theme.headerAlignment ?? "left"}
                disabled={disabled}
                options={[{ value: "left", label: "Left aligned" }, { value: "center", label: "Centre aligned" }, { value: "right", label: "Right aligned" }]}
                onChange={(event) => onThemeChange((current) => ({ ...current, headerAlignment: event.target.value as WebsiteTheme["headerAlignment"] }))}
              />
              <Select
                id="design-header-logo-shape"
                label="Logo shape"
                value={theme.headerLogoShape ?? "rounded"}
                disabled={disabled}
                options={[{ value: "square", label: "Square" }, { value: "rounded", label: "Rounded" }, { value: "circle", label: "Circle" }]}
                onChange={(event) => onThemeChange((current) => ({ ...current, headerLogoShape: event.target.value as WebsiteTheme["headerLogoShape"] }))}
              />
            </div>
            <div className="tb-design-studio__field-grid">
              <TextInput
                id="design-header-title"
                label="Header title"
                value={theme.headerTitle ?? ""}
                disabled={disabled}
                placeholder={clubName}
                maxLength={120}
                onChange={(event) => onThemeChange((current) => ({ ...current, headerTitle: event.target.value }))}
              />
              <TextInput
                id="design-header-tagline"
                label="Tagline"
                value={theme.headerTagline ?? ""}
                disabled={disabled}
                placeholder="Cricket. Community. Club life."
                maxLength={180}
                onChange={(event) => onThemeChange((current) => ({ ...current, headerTagline: event.target.value }))}
              />
            </div>
            <div className="tb-design-studio__colour-grid">
              <ThemeColourControl
                id="design-header-background"
                label="Header background"
                fallback={theme.primaryColour ?? "#0b3d2e"}
                value={theme.headerBackgroundColour}
                disabled={disabled}
                onChange={(colour) => onThemeChange((current) => ({ ...current, headerBackgroundColour: colour }))}
              />
              <ThemeColourControl
                id="design-header-text"
                label="Header text"
                fallback="#ffffff"
                value={theme.headerTextColour}
                disabled={disabled}
                onChange={(colour) => onThemeChange((current) => ({ ...current, headerTextColour: colour }))}
              />
            </div>
            <div className="tb-design-studio__checks" aria-label="Header elements">
              {[
                ["headerShowUtility", "Show utility bar", "Member login and club context"],
                ["headerShowNavigation", "Show page navigation", "Links to published pages"],
                ["headerShowJoin", "Show Join the club", "A clear call to action in the header"],
              ].map(([key, label, hint]) => (
                <label key={key} className="tb-design-studio__check">
                  <input
                    type="checkbox"
                    checked={theme[key as keyof WebsiteTheme] !== false}
                    disabled={disabled}
                    onChange={(event) => onThemeChange((current) => ({ ...current, [key]: event.target.checked }))}
                  />
                  <span><strong>{label}</strong><small>{hint}</small></span>
                </label>
              ))}
            </div>
            <div className="tb-design-studio__related" aria-label="Header content shortcuts">
              <strong>Header content</strong>
              <a href="/settings?section=branding">
                <span><b>Club logo</b><small>Change the logo used in the masthead.</small></span>
                <ChevronRight size={16} aria-hidden="true" />
              </a>
              <a href="/website?focus=content">
                <span><b>Links and sponsors</b><small>Manage navigation pages and add a Sponsors block.</small></span>
                <ChevronRight size={16} aria-hidden="true" />
              </a>
            </div>
          </div>
        )}
      </section>

      {showPreview && (
        <section className="tb-design-studio__preview" aria-label="Live design preview">
          <div className="tb-design-studio__preview-head">
            <div>
              <span className="tb-design-studio__eyebrow">Live preview</span>
              <strong>Public website</strong>
            </div>
            <div className="tb-builder__devices" role="group" aria-label="Preview size">
              {["desktop", "tablet", "mobile"].map((size) => (
                <button type="button" key={size} aria-pressed={previewWidth === size} onClick={() => onPreviewWidth(size)}>{size}</button>
              ))}
              <button type="button" className="tb-design-studio__hide-preview" onClick={onTogglePreview}>Hide</button>
            </div>
          </div>
          <SitePreview
            clubName={clubName}
            logoUrl={logoUrl}
            pages={pages}
            activePage={activePage}
            blocks={blocks}
            theme={theme}
            selectedBlock={-1}
            onSelectBlock={() => undefined}
            previewWidth={previewWidth}
          />
        </section>
      )}
    </div>
  );
}

function PreviewBlock({ block }: { block: ContentBlock }) {
  switch (block.kind) {
    case "hero":
      return (
        <div className="tb-builder__hero" style={block.url ? { backgroundImage: `linear-gradient(90deg,rgba(0,0,0,.65),rgba(0,0,0,.15)),url("${block.url}")`, backgroundSize: "cover", backgroundPosition: "center" } : undefined}>
          <h2>{block.text || "Your headline"}</h2>
          {block.caption && <p>{block.caption}</p>}
          {block.ctaLabel && <span className="tb-builder__cta">{block.ctaLabel}</span>}
        </div>
      );
    case "feature":
      return <div className="tb-builder__feature">{block.url && <img src={block.url} alt={block.alt ?? ""}/>}<div><small>{block.caption}</small><h3>{block.text}</h3>{block.items?.map((item,i) => <p key={i}>{item.value}</p>)}<strong>{block.ctaLabel}</strong></div></div>;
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
    case "news":
      return <p className="tb-preview__placeholder">Published club news</p>;
    case "results":
      return <p className="tb-preview__placeholder">Recent club results</p>;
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
