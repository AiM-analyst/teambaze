/**
 * @teambaze/website-engine — structured-configuration website builder.
 * Sites render from config, never hard-coded pages. Draft vs published
 * states enforced: unpublished content must not be publicly accessible.
 */
import type { WebsiteBlockType } from "@teambaze/shared-types";

export interface WebsiteBlock {
  id: string;
  type: WebsiteBlockType;
  config: Record<string, unknown>;
}

export interface WebsitePage {
  id: string;
  slug: string;
  title: string;
  blocks: WebsiteBlock[];
}

export interface WebsiteConfig {
  theme: Record<string, unknown>;
  navigation: { label: string; pageId: string }[];
  pages: WebsitePage[];
}
