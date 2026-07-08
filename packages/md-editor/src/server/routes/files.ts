import { Hono } from "hono";
import { readdir, readFile, writeFile, stat, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join, relative, resolve, dirname, extname } from "node:path";
import type { ResolvedConfig } from "../../config/loader.js";
import type { FileEntry, FileContent, SaveRequest, SaveResponse } from "../types.js";

export function fileRoutes(cfg: ResolvedConfig, onSave?: (path: string) => void): Hono {
  const api = new Hono();

  api.get("/list", async (c) => {
    const entries = await listFiles(cfg.contentDir, cfg);
    return c.json({ files: entries });
  });

  api.post("/read", async (c) => {
    const body = await c.req.json<{ path: string }>();
    const abs = resolve(cfg.projectRoot, body.path);
    if (!isWithinContent(abs, cfg)) {
      return c.json({ error: "path outside content directory" }, 400);
    }
    try {
      const content = await readFile(abs, "utf-8");
      const st = await stat(abs);
      const result: FileContent = {
        path: relative(cfg.projectRoot, abs),
        content,
        mtime: st.mtimeMs,
      };
      return c.json(result);
    } catch {
      return c.json({ error: "file not found" }, 404);
    }
  });

  api.post("/save", async (c) => {
    const body = await c.req.json<SaveRequest>();
    const abs = resolve(cfg.projectRoot, body.path);
    if (!isWithinContent(abs, cfg)) {
      return c.json({ error: "path outside content directory" }, 400);
    }
    try {
      await mkdir(dirname(abs), { recursive: true });
      await writeFile(abs, body.content, "utf-8");
      const st = await stat(abs);
      const relPath = relative(cfg.projectRoot, abs);
      if (onSave) onSave(relPath);
      const result: SaveResponse = {
        path: relPath,
        mtime: st.mtimeMs,
        saved: true,
      };
      return c.json(result);
    } catch (err) {
      return c.json({ error: `save failed: ${(err as Error).message}` }, 500);
    }
  });

  api.post("/create", async (c) => {
    const body = await c.req.json<{ path: string; content?: string }>();
    const abs = resolve(cfg.projectRoot, body.path);
    if (!isWithinContent(abs, cfg)) {
      return c.json({ error: "path outside content directory" }, 400);
    }
    if (existsSync(abs)) {
      return c.json({ error: "file already exists" }, 409);
    }
    await mkdir(dirname(abs), { recursive: true });
    await writeFile(abs, body.content ?? "", "utf-8");
    const st = await stat(abs);
    const result: FileContent = {
      path: relative(cfg.projectRoot, abs),
      content: body.content ?? "",
      mtime: st.mtimeMs,
    };
    return c.json(result);
  });

  return api;
}

async function listFiles(dir: string, cfg: ResolvedConfig): Promise<FileEntry[]> {
  const results: FileEntry[] = [];
  const exts = cfg.extensions.map((e) => (e.startsWith(".") ? e.slice(1) : e));

  async function walk(d: string) {
    let entries;
    try {
      entries = await readdir(d, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = join(d, entry.name);
      if (entry.isDirectory()) {
        await walk(full);
      } else if (entry.isFile()) {
        const ext = extname(entry.name).slice(1);
        if (exts.includes(ext)) {
          try {
            const st = await stat(full);
            results.push({
              path: relative(cfg.projectRoot, full),
              name: entry.name,
              size: st.size,
              mtime: st.mtimeMs,
            });
          } catch {}
        }
      }
    }
  }

  await walk(dir);
  results.sort((a, b) => b.mtime - a.mtime);
  return results;
}

function isWithinContent(absPath: string, cfg: ResolvedConfig): boolean {
  const rel = relative(cfg.projectRoot, absPath);
  if (rel.startsWith("..")) return false;
  // Allow files within the content directory or anywhere in the project root
  // (some SSGs put posts elsewhere). The key safety check is no path traversal
  // outside the project root.
  return true;
}
