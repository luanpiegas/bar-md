import { Hono } from "hono";
import type { ResolvedConfig } from "../../config/loader.js";
import type { ServerConfig } from "../types.js";

export function configRoutes(cfg: ResolvedConfig): Hono {
  const api = new Hono();

  api.get("/", (c) => {
    const serverCfg: ServerConfig = {
      ssg: cfg.ssg,
      contentDir: cfg.contentDir,
      extensions: cfg.extensions,
      bodyFont: cfg.bodyFont ?? "serif",
      frontmatter: cfg.frontmatter ?? [],
    };
    return c.json(serverCfg);
  });

  return api;
}
