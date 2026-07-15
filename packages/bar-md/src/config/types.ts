import type { StorageProvider } from "../providers/storage/types.js";
import type { PreviewProviderFactory } from "../providers/preview/types.js";

/**
 * bar project configuration.
 *
 * Loaded from `bar.config.ts` (or `.js`) at the project root. When
 * not provided, sensible defaults are auto-detected from the SSG.
 * absent, the editor auto-detects the SSG and uses sensible defaults.
 */
export type SSG = "astro" | "hugo" | "eleventy" | "next" | "none";

export interface MdEditorConfig {
  /** Directory (relative to project root) containing posts. Default: auto-detect. */
  contentDir?: string;
  /** Glob(s) for post files inside contentDir. Default: all .md and .mdx files. */
  contentGlob?: string | string[];
  /** File extensions to treat as posts. Default: ["md", "mdx"] */
  extensions?: string[];
  /** New-post template directory or built-in name. Default: "default". */
  template?: string;
  /** Editor UI font for the writing body. Default: "serif". */
  bodyFont?: "serif" | "sans" | "mono";
  /** Override the auto-detected SSG. */
  ssg?: SSG;
  /** Image upload settings. */
  images?: ImagesConfig;
  /** Live preview settings. */
  preview?: PreviewConfig;
  /** Frontmatter form schema (per-field definitions). */
  frontmatter?: FrontmatterField[];
  /** Custom storage provider (overrides images.storage). */
  storageProvider?: StorageProvider;
  /** Custom preview provider factory (overrides preview.provider). */
  previewProvider?: PreviewProviderFactory;
}

export interface ImagesConfig {
  /** "local" (v1) or a registered custom provider name. Default: "local". */
  storage?: string;
  /** For local storage: directory to write files into, relative to project root. */
  dir?: string;
  /** For local storage: URL prefix that maps to that dir. */
  urlPrefix?: string;
}

export interface PreviewConfig {
  /** "auto" | "astro" | "static". Default: "auto". */
  provider?: "auto" | "astro" | "static";
  /** Attach to an already-running dev server at this URL instead of spawning. */
  attachUrl?: string;
  /** Override the port to spawn on (else a free port is chosen). */
  port?: number;
}

export interface FrontmatterField {
  name: string;
  label?: string;
  type?: "string" | "text" | "date" | "datetime" | "boolean" | "tags" | "select" | "image";
  required?: boolean;
  default?: unknown;
  options?: string[];
  help?: string;
  /** SEO linkage: marks this field as the title/description/slug for SEO checks. */
  role?: "title" | "description" | "slug" | "cover";
}

export function defineConfig(config: MdEditorConfig): MdEditorConfig {
  return config;
}
