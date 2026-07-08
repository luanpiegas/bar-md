import { randomBytes } from "node:crypto";
import { resolve, relative, join } from "node:path";
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { loadConfig, type ResolvedConfig } from "../config/loader.js";
import { serveEditor } from "../server/index.js";
import { VERSION } from "../index.js";

export async function main(argv: string[]): Promise<void> {
  const args = argv.slice(2);
  const [cmd, ...rest] = args;

  if (!cmd || cmd === "help" || cmd === "--help" || cmd === "-h") {
    printHelp();
    return;
  }

  if (cmd === "--version" || cmd === "-v") {
    console.log(`md-editor v${VERSION}`);
    return;
  }

  switch (cmd) {
    case "edit":
      return cmdEdit(rest);
    case "new":
      return cmdNew(rest);
    case "list":
      return cmdList(rest);
    case "init":
      return cmdInit(rest);
    default:
      console.error(`md-editor: unknown command "${cmd}". Run "md-editor help" for usage.`);
      process.exit(1);
  }
}

async function cmdEdit(args: string[]): Promise<void> {
  if (args.length === 0) {
    console.error("md-editor edit: please specify a file path.");
    process.exit(1);
  }
  const filePath = args[0]!;
  const projectRoot = findProjectRoot();
  const abs = resolve(projectRoot, filePath);

  if (!existsSync(abs)) {
    console.error(`md-editor: file not found: ${filePath}`);
    process.exit(1);
  }

  const relPath = relative(projectRoot, abs);
  await startServer(projectRoot, relPath);
}

async function cmdNew(args: string[]): Promise<void> {
  const projectRoot = findProjectRoot();
  const cfg = await loadConfig(projectRoot);

  let filePath = args[0];
  if (!filePath) {
    // Default: content-dir/new-post.md
    const slug = `new-post-${Date.now()}`;
    filePath = join(relative(projectRoot, cfg.contentDir), `${slug}.md`);
  }

  const abs = resolve(projectRoot, filePath);
  if (existsSync(abs)) {
    console.error(`md-editor: file already exists: ${filePath}`);
    process.exit(1);
  }

  const template = generateDefaultTemplate(cfg);
  await mkdir(resolve(abs, ".."), { recursive: true });
  await writeFile(abs, template, "utf-8");

  const relPath = relative(projectRoot, abs);
  console.log(`Created: ${relPath}`);
  await startServer(projectRoot, relPath);
}

async function cmdList(_args: string[]): Promise<void> {
  const projectRoot = findProjectRoot();
  const cfg = await loadConfig(projectRoot);
  const { fileRoutes } = await import("../server/routes/files.js");
  const api = fileRoutes(cfg);
  const res = await api.request("/list");
  const data = (await res.json()) as { files: { path: string; name: string; mtime: number }[] };
  if (data.files.length === 0) {
    console.log("No posts found.");
    return;
  }
  for (const f of data.files) {
    const date = new Date(f.mtime).toLocaleDateString();
    console.log(`  ${date}  ${f.path}`);
  }
}

async function cmdInit(_args: string[]): Promise<void> {
  const projectRoot = findProjectRoot();
  const configPath = join(projectRoot, "md-editor.config.ts");
  if (existsSync(configPath)) {
    console.error("md-editor: md-editor.config.ts already exists.");
    process.exit(1);
  }
  const stub = `import { defineConfig } from "@md-editor/cli/config";

export default defineConfig({
  // Add your configuration here.
  // Run \`md-editor\` to start editing with auto-detected defaults.
});
`;
  await writeFile(configPath, stub, "utf-8");
  console.log(`Created: ${relative(projectRoot, configPath)}`);
}

function generateDefaultTemplate(cfg: ResolvedConfig): string {
  const today = new Date().toISOString().slice(0, 10);
  const fields = cfg.frontmatter ?? [];
  const lines: string[] = ["---"];

  for (const field of fields) {
    const name = field.name;
    if (name === "title") {
      lines.push(`title: "Untitled"`);
    } else if (name === "description") {
      lines.push(`description: ""`);
    } else if (name === "pubDate" || name === "date") {
      lines.push(`${name}: ${today}`);
    } else if (name === "draft") {
      lines.push(`draft: true`);
    } else if (name === "tags") {
      lines.push(`tags: []`);
    } else if (name === "author") {
      lines.push(`author: ""`);
    } else if (field.type === "boolean") {
      lines.push(`${name}: false`);
    } else if (field.type === "tags") {
      lines.push(`${name}: []`);
    } else if (field.default !== undefined) {
      lines.push(`${name}: ${JSON.stringify(field.default)}`);
    } else {
      lines.push(`${name}: ""`);
    }
  }

  lines.push("---", "", "Start writing here.");
  return lines.join("\n") + "\n";
}

async function startServer(projectRoot: string, openFile?: string): Promise<void> {
  const cfg = await loadConfig(projectRoot);
  const token = randomBytes(24).toString("hex");
  const port = 3000;

  const { url, stop } = await serveEditor({
    config: cfg,
    token,
    port,
    openFile,
  });

  console.log(`\n  md-editor v${VERSION}`);
  console.log(`  SSG: ${cfg.ssg}`);
  console.log(`  Content: ${relative(projectRoot, cfg.contentDir)}`);
  if (openFile) console.log(`  Editing: ${openFile}`);
  console.log(`\n  → ${url}\n`);
  console.log(`  Press Ctrl+C to stop.`);

  process.on("SIGINT", () => {
    stop();
    process.exit(0);
  });
}

function findProjectRoot(startDir: string = process.cwd()): string {
  let dir = resolve(startDir);
  while (dir !== "/") {
    if (
      existsSync(join(dir, "md-editor.config.ts")) ||
      existsSync(join(dir, "md-editor.config.js")) ||
      existsSync(join(dir, "package.json")) ||
      existsSync(join(dir, "astro.config.mjs")) ||
      existsSync(join(dir, "astro.config.ts")) ||
      existsSync(join(dir, "hugo.toml")) ||
      existsSync(join(dir, ".git"))
    ) {
      return dir;
    }
    dir = resolve(dir, "..");
  }
  return process.cwd();
}

function printHelp(): void {
  console.log(`md-editor v${VERSION}

A local markdown editor for static site generator blogs.

USAGE
  md-editor                 list posts and open one
  md-editor edit <file>     open an existing .md / .mdx file
  md-editor new [path]      create a new post from a template
  md-editor list            list posts in the configured content directory
  md-editor init            scaffold md-editor.config.ts in this project

OPTIONS
  -h, --help                show this help
  -v, --version             print version

The editor runs a local server at http://127.0.0.1:<port>/?token=<random>.
It auto-detects your SSG (astro/hugo/eleventy/next) from your project files,
or reads md-editor.config.ts if present.`);
}

main(process.argv);
