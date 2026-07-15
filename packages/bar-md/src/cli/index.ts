import { randomBytes } from "crypto";
import { resolve, relative, join } from "path";
import { existsSync } from "fs";
import { mkdir, writeFile } from "fs/promises";
import { dump as yamlDump } from "js-yaml";
import chalk from "chalk";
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
    console.log(chalk.bold(`bar v${VERSION}`));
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
      console.error(chalk.red(`bar: unknown command "${cmd}". Run "bar help" for usage.`));
      process.exit(1);
  }
}

async function cmdEdit(args: string[]): Promise<void> {
  if (args.length === 0) {
    console.error(chalk.red("bar edit: please specify a file path."));
    process.exit(1);
  }
  const filePath = args[0]!;
  const projectRoot = findProjectRoot();
  const abs = resolve(projectRoot, filePath);

  if (!existsSync(abs)) {
    console.error(chalk.red(`bar: file not found: ${filePath}`));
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
    const slug = `new-post-${Date.now()}`;
    filePath = join(relative(projectRoot, cfg.contentDir), `${slug}.md`);
  }

  const abs = resolve(projectRoot, filePath);
  if (existsSync(abs)) {
    console.error(chalk.red(`bar: file already exists: ${filePath}`));
    process.exit(1);
  }

  const template = generateDefaultTemplate(cfg);
  await mkdir(resolve(abs, ".."), { recursive: true });
  await writeFile(abs, template, "utf-8");

  const relPath = relative(projectRoot, abs);
  console.log(chalk.green(`\u2713 Created: ${relPath}`));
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
    console.log(chalk.dim("No posts found."));
    return;
  }
  for (const f of data.files) {
    const date = chalk.dim(new Date(f.mtime).toLocaleDateString());
    console.log(`  ${date}  ${chalk.bold(f.path)}`);
  }
}

async function cmdInit(_args: string[]): Promise<void> {
  const projectRoot = findProjectRoot();
  const configPath = join(projectRoot, "bar.config.ts");
  if (existsSync(configPath)) {
    console.error(chalk.red("bar: bar.config.ts already exists."));
    process.exit(1);
  }
  const stub = `import { defineConfig } from "bar-md/config";

export default defineConfig({
  // Add your configuration here.
  // Run \`bar\` to start editing with auto-detected defaults.
});
`;
  await writeFile(configPath, stub, "utf-8");
  console.log(chalk.green(`\u2713 Created: ${relative(projectRoot, configPath)}`));
}

function generateDefaultTemplate(cfg: ResolvedConfig): string {
  const today = new Date().toISOString().slice(0, 10);
  const fields = cfg.frontmatter ?? [];
  const data: Record<string, unknown> = {};

  for (const field of fields) {
    const name = field.name;
    if (name === "title") {
      data[name] = "Untitled";
    } else if (name === "description") {
      data[name] = "";
    } else if (name === "pubDate" || name === "date") {
      data[name] = today;
    } else if (name === "draft") {
      data[name] = true;
    } else if (name === "tags" || field.type === "tags") {
      data[name] = [];
    } else if (name === "author") {
      data[name] = "";
    } else if (field.type === "boolean") {
      data[name] = field.default ?? false;
    } else if (field.default !== undefined) {
      data[name] = field.default;
    } else {
      data[name] = "";
    }
  }

  const yamlStr = yamlDump(data, { indent: 2, lineWidth: 120, noRefs: true });
  return `---\n${yamlStr}---\n\nStart writing here.\n`;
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

  console.log(`\n  ${chalk.bold(`bar v${VERSION}`)}`);
  console.log(`  ${chalk.dim("SSG:")} ${cfg.ssg}`);
  console.log(`  ${chalk.dim("Content:")} ${relative(projectRoot, cfg.contentDir)}`);
  if (openFile) console.log(`  ${chalk.dim("Editing:")} ${openFile}`);
  console.log(`\n  ${chalk.cyan("\u2192 " + url)}\n`);
  console.log(`  ${chalk.dim("Press Ctrl+C to stop.")}`);

  process.on("SIGINT", () => {
    stop();
    process.exit(0);
  });
}

function findProjectRoot(startDir: string = process.cwd()): string {
  let dir = resolve(startDir);
  while (dir !== "/") {
    if (
      existsSync(join(dir, "bar.config.ts")) ||
      existsSync(join(dir, "bar.config.js")) ||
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
  console.log(`${chalk.bold(`bar v${VERSION}`)}

  ${chalk.dim("A local markdown editor for static site generator blogs.")}

  ${chalk.bold("USAGE")}
    ${chalk.cyan("bar")}                       ${chalk.dim("list posts and open one")}
    ${chalk.cyan("bar edit <file>")}           ${chalk.dim("open an existing .md / .mdx file")}
    ${chalk.cyan("bar new [path]")}            ${chalk.dim("create a new post from a template")}
    ${chalk.cyan("bar list")}                  ${chalk.dim("list posts in the configured content directory")}
    ${chalk.cyan("bar init")}                  ${chalk.dim("scaffold bar.config.ts in this project")}

  ${chalk.bold("OPTIONS")}
    ${chalk.cyan("-h, --help")}                ${chalk.dim("show this help")}
    ${chalk.cyan("-v, --version")}             ${chalk.dim("print version")}

  ${chalk.dim("The editor runs a local server at")} ${chalk.underline("http://localhost:<port>/?token=<random>")}${chalk.dim(".")}
  ${chalk.dim("It auto-detects your SSG (astro/hugo/eleventy/next) from your project files,")}
  ${chalk.dim("or reads bar.config.ts if present.")}`);
}

main(process.argv);
