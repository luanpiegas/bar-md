import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { join, resolve, basename, sep } from "node:path";
import type { PreviewProvider, PreviewContext } from "./types.js";
import type { ResolvedConfig } from "../../config/loader.js";

/**
 * Spawns or attaches to an `astro dev` server and maps content files to their
 * preview routes.
 *
 * Route mapping: for a typical Astro content collection at
 * `src/content/blog/my-post.md`, the preview URL is `/blog/my-post/`.
 * This follows the common `src/pages/blog/[slug].astro` pattern. The content
 * directory name (e.g. "blog") and the file name (minus extension) form the
 * slug. This can be overridden via config.
 */
export class AstroPreviewProvider implements PreviewProvider {
  readonly name = "astro";
  private proc: ChildProcess | null = null;
  private baseUrl: string | null = null;

  constructor(private readonly ctx: PreviewContext) {}

  async start(): Promise<{ baseUrl: string }> {
    const cfg = this.ctx.config as ResolvedConfig;

    // Attach to existing server if configured
    if (cfg.preview?.attachUrl) {
      this.baseUrl = cfg.preview.attachUrl.replace(/\/$/, "");
      this.ctx.log(`preview: attached to ${this.baseUrl}`);
      return { baseUrl: this.baseUrl };
    }

    // Spawn astro dev
    const port = cfg.preview?.port ?? 4321;
    const astroBin = await this.findAstroBin(cfg.projectRoot);
    if (!astroBin) {
      throw new Error("preview: astro not found in project");
    }

    this.baseUrl = `http://localhost:${port}`;

    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error("preview: astro dev did not start within 30s"));
      }, 30000);

      this.proc = spawn(astroBin, ["dev", "--port", String(port), "--host", "127.0.0.1"], {
        cwd: cfg.projectRoot,
        stdio: ["ignore", "pipe", "pipe"],
        env: { ...process.env, FORCE_COLOR: "0" },
      });

      const onReady = (data: Buffer) => {
        const text = data.toString();
        this.ctx.log(`preview(astro): ${text.trim()}`);
        if (text.includes("Local") && (text.includes(`localhost:${port}`) || text.includes(`127.0.0.1:${port}`))) {
          clearTimeout(timeout);
          resolve({ baseUrl: this.baseUrl! });
        }
      };

      this.proc.stdout?.on("data", onReady);
      this.proc.stderr?.on("data", onReady);

      this.proc.on("error", (err) => {
        clearTimeout(timeout);
        reject(new Error(`preview: failed to spawn astro dev: ${err.message}`));
      });

      this.proc.on("exit", (code) => {
        if (code !== null && code !== 0) {
          this.ctx.log(`preview: astro dev exited with code ${code}`);
        }
      });
    });
  }

  async stop(): Promise<void> {
    if (this.proc) {
      this.proc.kill("SIGTERM");
      this.proc = null;
    }
  }

  urlFor(filePath: string): string | null {
    if (!this.baseUrl) return null;

    const cfg = this.ctx.config as ResolvedConfig;
    const contentDir = cfg.contentDir;

    // filePath is relative to project root, e.g. "src/content/blog/my-post.md"
    // contentDir is absolute, e.g. "/abs/project/src/content/blog"
    const absPath = resolve(cfg.projectRoot, filePath);

    // If the file is inside the content dir, derive the slug
    if (absPath.startsWith(contentDir)) {
      const rel = absPath.slice(contentDir.length + 1); // "my-post.md" or "sub/my-post.md"
      const slug = basename(rel).replace(/\.(md|mdx)$/, "");
      const collectionName = basename(contentDir); // "blog"
      return `${this.baseUrl}/${collectionName}/${slug}/`;
    }

    // If it's a page file (e.g. src/pages/about.astro), map to /about/
    const pagesDir = join(cfg.projectRoot, "src", "pages");
    if (absPath.startsWith(pagesDir)) {
      const rel = absPath.slice(pagesDir.length + 1);
      const slug = basename(rel).replace(/\.(astro|md|mdx)$/, "");
      if (slug === "index") return `${this.baseUrl}/`;
      return `${this.baseUrl}/${slug}/`;
    }

    return null;
  }

  private async findAstroBin(projectRoot: string): Promise<string | null> {
    const local = join(projectRoot, "node_modules", ".bin", "astro");
    if (existsSync(local)) return local;
    return null;
  }
}
