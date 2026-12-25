/**
 * Pure website content helpers.
 *
 * Deliberately free of database and framework imports so the block
 * normaliser can be unit-tested directly. The renderer and the write path
 * both use this — a block the editor cannot produce can never be stored, and
 * a block the renderer does not understand can never be rendered.
 *
 * Every string is length-capped and every URL is scheme-checked here, so a
 * stored block is always safe to render without a second pass.
 */

/** Block kinds the editor can produce. Anything else is rejected. */
export const BLOCK_KINDS = [
  "hero",
  "feature",
  "heading",
  "paragraph",
  "image",
  "gallery",
  "cta",
  "contact",
  "teams",
  "fixtures",
  "results",
  "leagueTable",
  "events",
  "news",
  "sponsors",
  "stats",
  "divider",
  "video",
  "social",
  "enquiry",
] as const;
export type BlockKind = (typeof BLOCK_KINDS)[number];

export type BlockAlign = "left" | "center" | "right";

export interface BlockItem {
  label?: string;
  value?: string;
  url?: string;
  alt?: string;
}

export interface ContentBlock {
  kind: BlockKind;
  /** Heading / paragraph / CTA / hero sub-heading text. */
  text?: string;
  /** Heading level for `heading` blocks. */
  level?: 2 | 3;
  /** Link or media URL (image, video, CTA target). */
  url?: string;
  /** Image alt text. */
  alt?: string;
  /** Image caption. */
  caption?: string;
  /** Button label for `cta` and `hero`. */
  ctaLabel?: string;
  /** Button target for `cta` and `hero`. */
  ctaUrl?: string;
  align?: BlockAlign;
  /** Repeating entries for gallery / sponsors / stats / social. */
  items?: BlockItem[];
}

const MAX_BLOCKS = 60;
const MAX_BLOCK_TEXT = 4000;
const MAX_ITEMS = 24;
const MAX_ITEM_TEXT = 300;

const ALIGNMENTS: BlockAlign[] = ["left", "center", "right"];

/**
 * Only schemes a public page may link to. `javascript:` and `data:` are
 * rejected outright; a relative path is allowed for in-site links.
 */
export function isSafeUrl(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed.length === 0) return false;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return true;
  if (trimmed.startsWith("#")) return true;
  try {
    const parsed = new URL(trimmed);
    return ["http:", "https:", "mailto:", "tel:"].includes(parsed.protocol);
  } catch {
    return false;
  }
}

function str(value: unknown, max: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (trimmed.length === 0) return undefined;
  return trimmed.slice(0, max);
}

function safeUrl(value: unknown): string | undefined {
  const candidate = str(value, 2000);
  if (!candidate) return undefined;
  return isSafeUrl(candidate) ? candidate : undefined;
}

function normaliseItems(input: unknown): BlockItem[] | undefined {
  if (!Array.isArray(input)) return undefined;
  const out: BlockItem[] = [];
  for (const raw of input.slice(0, MAX_ITEMS)) {
    if (!raw || typeof raw !== "object") continue;
    const item: BlockItem = {
      label: str((raw as BlockItem).label, MAX_ITEM_TEXT),
      value: str((raw as BlockItem).value, MAX_ITEM_TEXT),
      url: safeUrl((raw as BlockItem).url),
      alt: str((raw as BlockItem).alt, MAX_ITEM_TEXT),
    };
    if (item.label || item.value || item.url || item.alt) out.push(item);
  }
  return out.length > 0 ? out : undefined;
}

/** Coerce untrusted JSON into the block shape the renderer understands. */
export function normaliseBlocks(input: unknown): ContentBlock[] {
  if (!Array.isArray(input)) return [];
  const out: ContentBlock[] = [];
  for (const raw of input.slice(0, MAX_BLOCKS)) {
    if (!raw || typeof raw !== "object") continue;
    const kind = (raw as { kind?: unknown }).kind;
    if (typeof kind !== "string" || !BLOCK_KINDS.includes(kind as BlockKind)) continue;
    const source = raw as Record<string, unknown>;
    const level = source.level === 3 ? 3 : source.level === 2 ? 2 : undefined;
    const align = ALIGNMENTS.includes(source.align as BlockAlign)
      ? (source.align as BlockAlign)
      : undefined;
    const block: ContentBlock = {
      kind: kind as BlockKind,
      text: str(source.text, MAX_BLOCK_TEXT),
      level,
      url: safeUrl(source.url),
      alt: str(source.alt, MAX_ITEM_TEXT),
      caption: str(source.caption, MAX_ITEM_TEXT),
      ctaLabel: str(source.ctaLabel, 80),
      ctaUrl: safeUrl(source.ctaUrl),
      align,
      items: normaliseItems(source.items),
    };
    // Drop keys that ended up undefined so stored JSON stays small.
    for (const key of Object.keys(block) as Array<keyof ContentBlock>) {
      if (block[key] === undefined) delete block[key];
    }
    out.push(block);
  }
  return out;
}

export function slugifyPage(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_-]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 110);
}

/** Human label for a block kind, used by the editor and the audit trail. */
export const BLOCK_LABELS: Record<BlockKind, string> = {
  feature: "Image & story",
  hero: "Hero banner",
  heading: "Heading",
  paragraph: "Paragraph",
  image: "Image",
  gallery: "Image gallery",
  cta: "Call to action",
  contact: "Contact details",
  teams: "Teams list",
  fixtures: "Upcoming fixtures",
  results: "Recent results",
  leagueTable: "League table",
  events: "Club events",
  news: "Club news",
  sponsors: "Sponsors",
  stats: "Club stats",
  divider: "Divider",
  video: "Video embed",
  social: "Social links",
  enquiry: "Contact form",
};
