import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import { mkdtempSync, writeFileSync, rmSync, mkdirSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { fileRoutes } from "../server/routes/files.js";
import type { ResolvedConfig } from "../config/loader.js";

interface ListResponse {
  files: { path: string; name: string; mtime: number; size?: number }[];
}

interface FileContentResponse {
  path: string;
  content: string;
  mtime: number;
}

interface SaveResponse {
  path: string;
  mtime: number;
  saved: boolean;
}

let tmpDir: string;
let cfg: ResolvedConfig;

beforeEach(() => {
  tmpDir = mkdtempSync(join(tmpdir(), "bar-files-"));
  mkdirSync(join(tmpDir, "content"), { recursive: true });
  cfg = {
    projectRoot: tmpDir,
    contentDir: join(tmpDir, "content"),
    contentGlob: "**/*.{md,mdx}",
    extensions: ["md", "mdx"],
    ssg: "none",
    bodyFont: "serif",
    images: { storage: "local", dir: "public/images", urlPrefix: "/images" },
    preview: { provider: "static" },
  };
});

afterEach(() => {
  rmSync(tmpDir, { recursive: true, force: true });
});

describe("fileRoutes", () => {
  describe("list", () => {
    it("returns empty list when no files", async () => {
      const app = fileRoutes(cfg);
      const res = await app.request("/list");
      const data: ListResponse = await res.json() as ListResponse;
      expect(data.files).toEqual([]);
    });

    it("lists files in content directory", async () => {
      writeFileSync(join(tmpDir, "content", "post.md"), "# Hello", "utf-8");
      writeFileSync(join(tmpDir, "content", "draft.md"), "# Draft", "utf-8");
      const app = fileRoutes(cfg);
      const res = await app.request("/list");
      const data: ListResponse = await res.json() as ListResponse;
      expect(data.files).toHaveLength(2);
      expect(data.files.map((f) => f.name).sort()).toEqual(["draft.md", "post.md"]);
    });

    it("only includes configured extensions", async () => {
      writeFileSync(join(tmpDir, "content", "post.md"), "# Hello", "utf-8");
      writeFileSync(join(tmpDir, "content", "post.txt"), "hello", "utf-8");
      const app = fileRoutes(cfg);
      const res = await app.request("/list");
      const data: ListResponse = await res.json() as ListResponse;
      expect(data.files).toHaveLength(1);
      expect(data.files[0]!.name).toBe("post.md");
    });

    it("recurses into subdirectories", async () => {
      mkdirSync(join(tmpDir, "content", "blog"), { recursive: true });
      writeFileSync(join(tmpDir, "content", "blog", "post.md"), "# Hello", "utf-8");
      const app = fileRoutes(cfg);
      const res = await app.request("/list");
      const data: ListResponse = await res.json() as ListResponse;
      expect(data.files).toHaveLength(1);
    });
  });

  describe("read", () => {
    it("reads file content", async () => {
      writeFileSync(join(tmpDir, "content", "post.md"), "# Hello\nWorld", "utf-8");
      const app = fileRoutes(cfg);
      const res = await app.request("/read", {
        method: "POST",
        body: JSON.stringify({ path: "content/post.md" }),
        headers: { "Content-Type": "application/json" },
      });
      const data: FileContentResponse = await res.json() as FileContentResponse;
      expect(data.content).toBe("# Hello\nWorld");
      expect(data.path).toBe("content/post.md");
    });

    it("returns 404 for missing file", async () => {
      const app = fileRoutes(cfg);
      const res = await app.request("/read", {
        method: "POST",
        body: JSON.stringify({ path: "content/nope.md" }),
        headers: { "Content-Type": "application/json" },
      });
      expect(res.status).toBe(404);
    });

    it("rejects path outside project root", async () => {
      const app = fileRoutes(cfg);
      const res = await app.request("/read", {
        method: "POST",
        body: JSON.stringify({ path: "../etc/passwd" }),
        headers: { "Content-Type": "application/json" },
      });
      expect(res.status).toBe(400);
    });
  });

  describe("save", () => {
    it("writes file content", async () => {
      const app = fileRoutes(cfg);
      const res = await app.request("/save", {
        method: "POST",
        body: JSON.stringify({ path: "content/post.md", content: "# Updated" }),
        headers: { "Content-Type": "application/json" },
      });
      const data: SaveResponse = await res.json() as SaveResponse;
      expect(data.saved).toBe(true);
      expect(data.path).toBe("content/post.md");
    });

    it("creates intermediate directories", async () => {
      const app = fileRoutes(cfg);
      await app.request("/save", {
        method: "POST",
        body: JSON.stringify({ path: "content/deep/nested/post.md", content: "hi" }),
        headers: { "Content-Type": "application/json" },
      });
      const res = await app.request("/read", {
        method: "POST",
        body: JSON.stringify({ path: "content/deep/nested/post.md" }),
        headers: { "Content-Type": "application/json" },
      });
      expect(res.status).toBe(200);
    });

    it("rejects path traversal", async () => {
      const app = fileRoutes(cfg);
      const res = await app.request("/save", {
        method: "POST",
        body: JSON.stringify({ path: "../outside.md", content: "hi" }),
        headers: { "Content-Type": "application/json" },
      });
      expect(res.status).toBe(400);
    });
  });

  describe("create", () => {
    it("creates a new file", async () => {
      const app = fileRoutes(cfg);
      const res = await app.request("/create", {
        method: "POST",
        body: JSON.stringify({ path: "content/new.md", content: "# New" }),
        headers: { "Content-Type": "application/json" },
      });
      expect(res.status).toBe(200);
      const data: FileContentResponse = await res.json() as FileContentResponse;
      expect(data.path).toBe("content/new.md");
      expect(data.content).toBe("# New");
    });

    it("returns 409 if file already exists", async () => {
      writeFileSync(join(tmpDir, "content", "post.md"), "existing", "utf-8");
      const app = fileRoutes(cfg);
      const res = await app.request("/create", {
        method: "POST",
        body: JSON.stringify({ path: "content/post.md" }),
        headers: { "Content-Type": "application/json" },
      });
      expect(res.status).toBe(409);
    });
  });
});
