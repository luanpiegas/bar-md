/**
 * Build script: builds the Vite client + bundles the server/CLI with bun.
 * Output: dist/ (client assets + cli.js + server modules)
 */
import { spawn } from "child_process";
import { existsSync, rmSync, mkdirSync, readFileSync, writeFileSync, chmodSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const here = dirname(fileURLToPath(import.meta.url));
const pkgRoot = resolve(here, "..");

// Clean dist
const distDir = resolve(pkgRoot, "dist");
if (existsSync(distDir)) {
  rmSync(distDir, { recursive: true });
}
mkdirSync(distDir, { recursive: true });

// 1. Build Vite client → dist/client
console.log("→ Building client (Vite)...");
await new Promise<void>((resolve, reject) => {
  const child = spawn("bunx", ["vite", "build"], {
    cwd: pkgRoot,
    stdio: "inherit",
    shell: true,
  });
  child.on("exit", (code) => {
    if (code === 0) resolve();
    else reject(new Error(`Vite build failed with code ${code}`));
  });
});

// 2. Bundle server + CLI with bun build
console.log("→ Building server + CLI (bun build)...");

const entrypoints = [
  resolve(pkgRoot, "src/cli/index.ts"),
];

const result = await Bun.build({
  entrypoints,
  outdir: resolve(pkgRoot, "dist"),
  target: "bun",
  format: "esm",
  splitting: false,
  bundling: true,
  sourcemap: "linked",
  external: ["hono", "js-yaml", "marked"],
  root: resolve(pkgRoot, "src"),
});

if (!result.success) {
  for (const log of result.logs) {
    console.error(log);
  }
  process.exit(1);
}

// 3. Add shebang to the CLI entry so it works as a global bin
const cliOut = resolve(pkgRoot, "dist", "cli", "index.js");
if (existsSync(cliOut)) {
  const code = readFileSync(cliOut, "utf-8");
  if (!code.startsWith("#!")) {
    writeFileSync(cliOut, "#!/usr/bin/env bun\n" + code);
  }
  chmodSync(cliOut, 0o755);
}

console.log("→ Build complete:");
console.log(`  Client: dist/client/`);
console.log(`  Server: dist/ (${result.outputs.length} files)`);
