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
