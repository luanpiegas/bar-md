import { watch, type FSWatcher } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { resolve, relative } from "node:path";
import type { ResolvedConfig } from "../config/loader.js";
import type { WSMessage } from "./types.js";

export type WSSender = (msg: WSMessage) => void;

/**
 * Watches the currently-open file for external changes and notifies connected
 * WebSocket clients. When the client opens a different file, call `watchFile`
 * again to switch the watched path.
 */
export class FileWatcher {
  private watcher: FSWatcher | null = null;
  private currentPath: string | null = null;
  private debounce: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private cfg: ResolvedConfig,
    private send: WSSender,
  ) {}

  watchFile(relPath: string): void {
    const abs = resolve(this.cfg.projectRoot, relPath);
    if (this.currentPath === abs && this.watcher) return;

    this.stop();

    try {
      this.watcher = watch(abs, { persistent: false }, (eventType) => {
        if (this.debounce) clearTimeout(this.debounce);
        this.debounce = setTimeout(() => this.handleChange(abs, eventType), 150);
      });
      this.currentPath = abs;
      this.send({ type: "watching", path: relative(this.cfg.projectRoot, abs) });
    } catch {
      // file may not exist yet
    }
  }

  private async handleChange(abs: string, _eventType: string): Promise<void> {
    try {
      const content = await readFile(abs, "utf-8");
      const st = await stat(abs);
      this.send({
        type: "file-changed",
        path: relative(this.cfg.projectRoot, abs),
        content,
        mtime: st.mtimeMs,
      });
    } catch {
      // file deleted or inaccessible
    }
  }

  stop(): void {
    if (this.debounce) {
      clearTimeout(this.debounce);
      this.debounce = null;
    }
    if (this.watcher) {
      this.watcher.close();
      this.watcher = null;
    }
    this.currentPath = null;
  }
}
