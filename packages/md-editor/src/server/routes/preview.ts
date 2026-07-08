import { Hono } from "hono";
import { readFile } from "node:fs/promises";
import { resolve, relative } from "node:path";
import type { ResolvedConfig } from "../../config/loader.js";
import type { PreviewProvider } from "../../providers/preview/types.js";
import { AstroPreviewProvider } from "../../providers/preview/astro.js";
import { StaticFallbackProvider } from "../../providers/preview/static.js";
import { splitFrontmatterRaw, parseTitle } from "./render-utils.js";

export function previewRoutes(cfg: ResolvedConfig, provider: PreviewProvider): Hono {
  const api = new Hono();

  // Get the preview URL for a given file
  api.post("/url", async (c) => {
    const { path } = await c.req.json<{ path: string }>();
    const url = provider.urlFor(path);
    return c.json({
      url,
      provider: provider.name,
      available: url !== null,
    });
  });

  // Static render endpoint (used by StaticFallbackProvider)
  api.post("/render", async (c) => {
    const { path } = await c.req.json<{ path: string }>();
    const abs = resolve(cfg.projectRoot, path);
    try {
      const content = await readFile(abs, "utf-8");
      const title = parseTitle(content);
      if (provider instanceof StaticFallbackProvider) {
        const html = provider.render(content, title);
        return c.html(html);
      }
      return c.json({ error: "render only available for static provider" }, 400);
    } catch {
      return c.json({ error: "file not found" }, 404);
    }
  });

  return api;
}

export async function createPreviewProvider(cfg: ResolvedConfig): Promise<PreviewProvider> {
  const providerName = cfg.preview?.provider ?? "auto";

  if (cfg.previewProvider) {
    return cfg.previewProvider({
      projectRoot: cfg.projectRoot,
      config: cfg,
      log: (msg) => console.log(`  ${msg}`),
    });
  }

  if (providerName === "static") {
    return new StaticFallbackProvider();
  }

  if (providerName === "astro" || (providerName === "auto" && cfg.ssg === "astro")) {
    return new AstroPreviewProvider({
      projectRoot: cfg.projectRoot,
      config: cfg,
      log: (msg) => console.log(`  ${msg}`),
    });
  }

  return new StaticFallbackProvider();
}

// re-export for convenience
export { splitFrontmatterRaw, parseTitle };
