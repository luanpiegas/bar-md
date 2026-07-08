import { writeFile, readdir, stat, unlink, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join, extname } from "node:path";
import type { StorageProvider, StorageSaveInput, StorageSaveResult, StorageEntry } from "./types.js";

/**
 * Writes uploaded files into a local directory of the project and serves them
 * at a configurable URL prefix. The only storage provider in v1.
 */
export class LocalStorageProvider implements StorageProvider {
  readonly name = "local";

  constructor(
    private readonly opts: { dir: string; urlPrefix: string },
  ) {}

  async save(input: StorageSaveInput): Promise<StorageSaveResult> {
    const { dir, urlPrefix } = this.opts;
    await mkdir(dir, { recursive: true });

    const safeName = sanitizeFilename(input.filename);
    const finalName = await ensureUnique(dir, safeName);
    const fullPath = join(dir, finalName);

    await writeFile(fullPath, input.data);

    const url = `${urlPrefix.replace(/\/$/, "")}/${finalName}`;
    return { url, name: finalName };
  }

  async list(): Promise<StorageEntry[]> {
    const { dir, urlPrefix } = this.opts;
    if (!existsSync(dir)) return [];

    const entries = await readdir(dir);
    const results: StorageEntry[] = [];

    for (const name of entries) {
      const full = join(dir, name);
      const st = await stat(full).catch(() => null);
      if (st && st.isFile()) {
        results.push({
          name,
          url: `${urlPrefix.replace(/\/$/, "")}/${name}`,
          size: st.size,
        });
      }
    }

    return results.sort((a, b) => a.name.localeCompare(b.name));
  }

  async delete(name: string): Promise<void> {
    const fullPath = join(this.opts.dir, sanitizeFilename(name));
    if (fullPath.startsWith(this.opts.dir)) {
      await unlink(fullPath).catch(() => {});
    }
  }
}

function sanitizeFilename(name: string): string {
  // Keep it simple: alphanumerics, dash, underscore, dot
  const base = name.replace(/[^a-zA-Z0-9._-]/g, "-");
  // Collapse multiple dashes
  return base.replace(/-+/g, "-").replace(/^-|-$/g, "");
}

async function ensureUnique(dir: string, name: string): Promise<string> {
  if (!existsSync(join(dir, name))) return name;

  const ext = extname(name);
  const base = name.slice(0, name.length - ext.length);
  let counter = 1;

  while (existsSync(join(dir, `${base}-${counter}${ext}`))) {
    counter++;
  }

  return `${base}-${counter}${ext}`;
}
