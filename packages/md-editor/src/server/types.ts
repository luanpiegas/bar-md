/** Shared types for the md-editor server ↔ client API. */

import type { SSG } from "../config/types.js";

export interface ServerConfig {
  ssg: SSG;
  contentDir: string;
  extensions: string[];
  bodyFont: "serif" | "sans" | "mono";
  frontmatter: { name: string; label?: string; type?: string; required?: boolean; default?: unknown; options?: string[]; help?: string; role?: string }[];
}

export interface FileEntry {
  /** Path relative to project root. */
  path: string;
  /** File name only. */
  name: string;
  /** Size in bytes. */
  size: number;
  /** Last modified time (ms epoch). */
  mtime: number;
}

export interface FileContent {
  path: string;
  content: string;
  mtime: number;
}

export interface SaveRequest {
  path: string;
  content: string;
}

export interface SaveResponse {
  path: string;
  mtime: number;
  saved: boolean;
}

export type WSMessage =
  | { type: "file-changed"; path: string; content: string; mtime: number }
  | { type: "file-saved"; path: string; mtime: number }
  | { type: "watching"; path: string }
  | { type: "preview-refresh"; path: string; url: string | null }
  | { type: "error"; message: string };
