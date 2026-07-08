import { existsSync, readFileSync } from "node:fs";
import { resolve, join } from "node:path";
import type { MdEditorConfig, FrontmatterField, SSG } from "./types.js";

/**
 * Load md-editor.config.{ts,js,mjs} from the project root, or auto-detect
 * sensible defaults from the project's SSG config files.
 */
export async function loadConfig(projectRoot: string): Promise<ResolvedConfig> {
  const userConfig = await loadUserConfig(projectRoot);
  const ssg = userConfig?.ssg ?? detectSSG(projectRoot);
  const defaults = defaultsForSSG(ssg, projectRoot);

  const merged: MdEditorConfig = {
    ...defaults,
    ...userConfig,
    images: { ...defaults.images, ...userConfig?.images },
    preview: { ...defaults.preview, ...userConfig?.preview },
    frontmatter: userConfig?.frontmatter ?? defaults.frontmatter,
  };

  return {
    ...merged,
    ssg,
    projectRoot,
    contentDir: resolve(projectRoot, merged.contentDir ?? "content"),
    contentGlob: merged.contentGlob ?? "**/*.{md,mdx}",
    extensions: merged.extensions ?? ["md", "mdx"],
  };
}

export interface ResolvedConfig extends Omit<MdEditorConfig, "ssg" | "contentDir" | "contentGlob" | "extensions"> {
  ssg: SSG;
  projectRoot: string;
  contentDir: string;
  contentGlob: string | string[];
  extensions: string[];
}

async function loadUserConfig(projectRoot: string): Promise<MdEditorConfig | null> {
  const candidates = [
    "md-editor.config.ts",
    "md-editor.config.js",
    "md-editor.config.mjs",
  ];
  for (const name of candidates) {
    const p = join(projectRoot, name);
    if (existsSync(p)) {
      const mod = await import(`${p}?t=${Date.now()}`);
      const exported = mod.default ?? mod;
      return exported as MdEditorConfig;
    }
  }
  return null;
}

function detectSSG(projectRoot: string): SSG {
  if (existsSync(join(projectRoot, "astro.config.mjs")) || existsSync(join(projectRoot, "astro.config.ts")) || existsSync(join(projectRoot, "astro.config.js"))) {
    return "astro";
  }
  if (
    existsSync(join(projectRoot, "hugo.toml")) ||
    (existsSync(join(projectRoot, "config.toml")) && fileContains(join(projectRoot, "config.toml"), "hugo"))
  ) {
    return "hugo";
  }
  if (existsSync(join(projectRoot, "eleventy.config.js")) || existsSync(join(projectRoot, ".eleventy.js"))) {
    return "eleventy";
  }
  if (existsSync(join(projectRoot, "next.config.js")) || existsSync(join(projectRoot, "next.config.mjs"))) {
    return "next";
  }
  return "none";
}

function fileContains(path: string, needle: string): boolean {
  try {
    const content = readFileSync(path, "utf-8");
    return content.includes(needle);
  } catch {
    return false;
  }
}

function defaultsForSSG(ssg: SSG, projectRoot: string): MdEditorConfig {
  switch (ssg) {
    case "astro":
      return {
        ssg: "astro",
        contentDir: "src/content",
        contentGlob: "**/*.{md,mdx}",
        extensions: ["md", "mdx"],
        bodyFont: "serif",
        images: { storage: "local", dir: "public/images", urlPrefix: "/images" },
        preview: { provider: "astro" },
        frontmatter: astroFrontmatterDefaults(projectRoot),
      };
    case "hugo":
      return {
        ssg: "hugo",
        contentDir: "content",
        contentGlob: "**/*.{md}",
        extensions: ["md"],
        bodyFont: "serif",
        images: { storage: "local", dir: "static/images", urlPrefix: "/images" },
        preview: { provider: "static" },
        frontmatter: hugoFrontmatterDefaults(),
      };
    case "eleventy":
      return {
        ssg: "eleventy",
        contentDir: "src",
        contentGlob: "**/*.{md,mdx}",
        extensions: ["md", "mdx"],
        bodyFont: "serif",
        images: { storage: "local", dir: "img", urlPrefix: "/img" },
        preview: { provider: "static" },
        frontmatter: defaultFrontmatter(),
      };
    case "next":
      return {
        ssg: "next",
        contentDir: "content",
        contentGlob: "**/*.{md,mdx}",
        extensions: ["md", "mdx"],
        bodyFont: "serif",
        images: { storage: "local", dir: "public/images", urlPrefix: "/images" },
        preview: { provider: "static" },
        frontmatter: defaultFrontmatter(),
      };
    default:
      return {
        ssg: "none",
        contentDir: "content",
        contentGlob: "**/*.{md,mdx}",
        extensions: ["md", "mdx"],
        bodyFont: "serif",
        images: { storage: "local", dir: "public/images", urlPrefix: "/images" },
        preview: { provider: "static" },
        frontmatter: defaultFrontmatter(),
      };
  }
}

function astroFrontmatterDefaults(_projectRoot: string): FrontmatterField[] {
  return [
    { name: "title", type: "string", required: true, role: "title" },
    { name: "description", type: "text", role: "description" },
    { name: "pubDate", type: "date", required: true },
    { name: "updatedDate", type: "date" },
    { name: "tags", type: "tags", default: [] },
    { name: "draft", type: "boolean", default: false },
    { name: "author", type: "string" },
    { name: "cover", type: "image", role: "cover" },
  ];
}

function hugoFrontmatterDefaults(): FrontmatterField[] {
  return [
    { name: "title", type: "string", required: true, role: "title" },
    { name: "description", type: "text", role: "description" },
    { name: "date", type: "datetime", required: true },
    { name: "draft", type: "boolean", default: false },
    { name: "tags", type: "tags", default: [] },
    { name: "categories", type: "tags", default: [] },
    { name: "cover", type: "image", role: "cover" },
  ];
}

function defaultFrontmatter(): FrontmatterField[] {
  return [
    { name: "title", type: "string", required: true, role: "title" },
    { name: "description", type: "text", role: "description" },
    { name: "date", type: "datetime", required: true },
    { name: "tags", type: "tags", default: [] },
    { name: "draft", type: "boolean", default: false },
  ];
}
