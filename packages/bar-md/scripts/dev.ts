/**
 * Dev runner: starts the editor server (hono) and Vite (editor client).
 * The editor will auto-detect the project root from cwd (or a bar.config.ts).
 */
import { spawn } from "child_process";
import { randomBytes } from "crypto";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const here = dirname(fileURLToPath(import.meta.url));
const pkgRoot = resolve(here, "..");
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
];

const children: ReturnType<typeof spawn>[] = [];

for (const p of procs) {
  const child = spawn(p.cmd, {
    cwd: p.cwd,
    env: {
      ...process.env,
      MD_EDITOR_DEV: "true",
      MD_EDITOR_TOKEN: token,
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

console.log(`\n  bar dev

  Editor URL: http://localhost:5173/?token=${token}
  API URL:    http://localhost:3000/
\n`);
