/**
 * Dev-mode server entry. Used by scripts/dev.ts — reads config from env vars
 * instead of CLI args, so it can run alongside Vite without manual setup.
 */
import { loadConfig } from "../config/loader.js";
import { serveEditor } from "./index.js";

const projectRoot = process.env.MD_EDITOR_PROJECT ?? process.cwd();
const token = process.env.MD_EDITOR_TOKEN ?? "dev-token";
const port = 3000;

const cfg = await loadConfig(projectRoot);

// In dev mode, attach to the astro dev server that's already running on 4321
// (spawned by scripts/dev.ts). Override the config's attachUrl.
if (cfg.preview) {
  cfg.preview.attachUrl = "http://localhost:4321";
} else {
  cfg.preview = { provider: "astro", attachUrl: "http://127.0.0.1:4321" };
}

const openFile = "src/content/blog/hello-md-editor.md";

const { url, stop } = await serveEditor({
  config: cfg,
  token,
  port,
  dev: true,
  openFile,
});

console.log(`editor server → ${url}`);

process.on("SIGINT", () => {
  stop();
  process.exit(0);
});
