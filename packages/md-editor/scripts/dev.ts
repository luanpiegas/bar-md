/**
 * Dev runner: starts the editor server (hono), Vite (editor client), and
 * optionally the astro dev server for the test blog. Used during development
 * of the md-editor package itself.
 */
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const pkgRoot = resolve(here, "..");
const projectRoot = resolve(pkgRoot, "../../apps/astro-test");

const token = randomBytes(24).toString("hex");

interface Proc {
  name: string;
  cmd: string;
  cwd: string;
  color: string;
}

const procs: Proc[] = [
  {
    name: "editor-server",
    cmd: `bun run ${resolve(pkgRoot, "src/server/dev-serve.ts")}`,
    cwd: pkgRoot,
    color: "\x1b[36m",
  },
  {
    name: "vite",
    cmd: "bunx vite",
    cwd: pkgRoot,
    color: "\x1b[35m",
  },
  {
    name: "astro",
    cmd: "bun run dev",
    cwd: projectRoot,
    color: "\x1b[33m",
  },
];

const children: ReturnType<typeof spawn>[] = [];

for (const p of procs) {
  const child = spawn(p.cmd, {
    cwd: p.cwd,
    env: {
      ...process.env,
      MD_EDITOR_DEV: "true",
      MD_EDITOR_TOKEN: token,
      MD_EDITOR_PROJECT: projectRoot,
    },
    stdio: ["ignore", "pipe", "pipe"],
    shell: true,
  });
  children.push(child);

  const prefix = `${p.color}[${p.name}]\x1b[0m`;
  child.stdout?.on("data", (data) => {
    for (const line of data.toString().split("\n")) {
      if (line.trim()) process.stdout.write(`${prefix} ${line}\n`);
    }
  });
  child.stderr?.on("data", (data) => {
    for (const line of data.toString().split("\n")) {
      if (line.trim()) process.stderr.write(`${prefix} ${line}\n`);
    }
  });
  child.on("exit", (code) => {
    process.stderr.write(`${prefix} exited with code ${code}\n`);
    children.forEach((c) => c.kill());
    process.exit(code ?? 1);
  });
}

process.on("SIGINT", () => {
  children.forEach((c) => c.kill());
  process.exit(0);
});

console.log(`\n  md-editor dev
  Editor URL: http://127.0.0.1:5173/?token=${token}&file=src/content/blog/hello-md-editor.md
  Astro URL:  http://127.0.0.1:4321/
  API URL:    http://127.0.0.1:3000/
\n`);
