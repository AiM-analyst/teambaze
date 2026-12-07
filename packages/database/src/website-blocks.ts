/**
 * Pure website content helpers.
 *
 * Deliberately free of database and framework imports so the block
 * normaliser can be unit-tested directly. The renderer and the write path
 * both use this — a block the editor cannot produce can never be stored, and
 * a block the renderer does not understand can never be rendered.
 */

/** Block kinds the editor can produce. Anything else is rejected. */
export const BLOCK_KINDS = ["heading", "paragraph", "contact", "teams", "fixtures"] as const;
export type BlockKind = (typeof BLOCK_KINDS)[number];

export interface ContentBlock {
  kind: BlockKind;
  text?: string;
}

const MAX_BLOCKS = 40;
const MAX_BLOCK_TEXT = 4000;

/** Coerce untrusted JSON into the block shape the renderer understands. */
export function normaliseBlocks(input: unknown): ContentBlock[] {
  if (!Array.isArray(input)) return [];
  const out: ContentBlock[] = [];
  for (const raw of input.slice(0, MAX_BLOCKS)) {
    if (!raw || typeof raw !== "object") continue;
    const kind = (raw as { kind?: unknown }).kind;
    if (typeof kind !== "string" || !BLOCK_KINDS.includes(kind as BlockKind)) continue;
    const text = (raw as { text?: unknown }).text;
    out.push({
      kind: kind as BlockKind,
      text: typeof text === "string" ? text.slice(0, MAX_BLOCK_TEXT) : undefined,
    });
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
