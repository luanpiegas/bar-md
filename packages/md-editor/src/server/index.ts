import { Hono } from "hono";
import { existsSync } from "node:fs";
import { resolve, join } from "node:path";
import { readFile } from "node:fs/promises";
import type { ResolvedConfig } from "../config/loader.js";
import { tokenAuth } from "./auth.js";
import { fileRoutes } from "./routes/files.js";
import { configRoutes } from "./routes/config.js";
import { previewRoutes, createPreviewProvider } from "./routes/preview.js";
import { imageRoutes } from "./routes/images.js";
import { FileWatcher } from "./watcher.js";
import type { PreviewProvider } from "../providers/preview/types.js";
import type { WSMessage } from "./types.js";

export interface ServeOptions {
  config: ResolvedConfig;
  token: string;
  port?: number;
  /** If true, serve client from Vite dev server (not built assets). */
  dev?: boolean;
  /** Path to open initially (relative to project root). */
  openFile?: string;
  /** If false, skip starting the preview provider. */
  startPreview?: boolean;
}

interface WSClient {
  send: (msg: WSMessage) => void;
  ws: unknown;
}

export async function serveEditor(opts: ServeOptions): Promise<{ url: string; stop: () => void }> {
  const { config: cfg, token, port = 3000, dev = false, openFile, startPreview = true } = opts;

  // Start preview provider
  let previewProvider: PreviewProvider | null = null;
  let previewBaseUrl: string | null = null;
  if (startPreview) {
    try {
      previewProvider = await createPreviewProvider(cfg);
      const result = await previewProvider.start();
      previewBaseUrl = result.baseUrl;
      console.log(`  preview: ${previewProvider.name} → ${previewBaseUrl || "(same origin)"}`);
    } catch (err) {
      console.log(`  preview: unavailable (${(err as Error).message})`);
    }
  }

  const app = new Hono();
  app.use("*", tokenAuth(token));

  // API routes
  app.route("/api/config", configRoutes(cfg));
  app.route("/api/files", fileRoutes(cfg, (path) => {
    // Broadcast file-saved + preview-refresh to WS clients
    const previewUrl = previewProvider?.urlFor(path) ?? null;
    broadcast({ type: "preview-refresh", path, url: previewUrl });
  }));
  if (previewProvider) {
    app.route("/api/preview", previewRoutes(cfg, previewProvider));
  }
  app.route("/api/images", imageRoutes(cfg));

  // WebSocket clients
  const wsClients = new Set<WSClient>();
  const broadcast = (msg: WSMessage) => {
    for (const client of wsClients) {
      try {
        client.send(msg);
      } catch {}
    }
  };

  const watcher = new FileWatcher(cfg, broadcast);
  if (openFile) {
    watcher.watchFile(openFile);
  }

  // Serve client assets
  const clientDir = resolve(import.meta.dir, "../../dist/client");

  app.get("/", async (c) => {
    if (dev) {
      // In dev mode, Vite serves the page; this shouldn't be hit.
      return c.text("Run the Vite dev server for client assets.", 503);
    }
    const html = await readClientAsset(clientDir, "index.html");
    if (html === null) return c.text("Editor client not built. Run `md-editor build`.", 500);
    // Inject token into the page for the client to pick up
    const injected = html.replace(
      "</head>",
      `<script>window.__MD_EDITOR_TOKEN__ = ${JSON.stringify(token)};</script></head>`,
    );
    return c.html(injected);
  });

  app.get("*", async (c) => {
    if (dev) return c.text("Not found", 404);
    const assetPath = c.req.path.slice(1); // remove leading /
    const content = await readClientAsset(clientDir, assetPath);
    if (content === null) return c.text("Not found", 404);
    return new Response(content, {
      headers: { "Content-Type": guessMime(assetPath) },
    });
  });

  const server = Bun.serve({
    port,
    hostname: "127.0.0.1",
    fetch(req, srv) {
      const url = new URL(req.url);
      if (url.pathname === "/ws") {
        if (srv.upgrade(req)) {
          return;
        }
        return new Response("WebSocket upgrade failed", { status: 400 });
      }
      return app.fetch(req);
    },
    websocket: {
      open(ws) {
        const client: WSClient = {
          send: (msg) => ws.send(JSON.stringify(msg)),
          ws,
        };
        wsClients.add(client);
        if (openFile) {
          ws.send(JSON.stringify({ type: "watching", path: openFile }));
        }
      },
      message(ws, raw) {
        try {
          const msg = JSON.parse(typeof raw === "string" ? raw : raw.toString());
          if (msg.type === "watch" && typeof msg.path === "string") {
            watcher.watchFile(msg.path);
          }
        } catch {}
      },
      close(ws) {
        for (const client of wsClients) {
          if (client.ws === ws) {
            wsClients.delete(client);
          }
        }
      },
    },
  });

  const url = `http://127.0.0.1:${server.port}/?token=${token}`;

  return {
    url,
    stop: () => {
      watcher.stop();
      previewProvider?.stop();
      server.stop();
    },
  };
}

async function readClientAsset(dir: string, path: string): Promise<string | null> {
  const full = join(dir, path);
  if (!full.startsWith(dir)) return null; // prevent path traversal
  if (!existsSync(full)) return null;
  return readFile(full, "utf-8");
}

function guessMime(path: string): string {
  if (path.endsWith(".html")) return "text/html; charset=utf-8";
  if (path.endsWith(".js")) return "application/javascript; charset=utf-8";
  if (path.endsWith(".css")) return "text/css; charset=utf-8";
  if (path.endsWith(".json")) return "application/json; charset=utf-8";
  if (path.endsWith(".svg")) return "image/svg+xml";
  if (path.endsWith(".woff2")) return "font/woff2";
  return "application/octet-stream";
}
