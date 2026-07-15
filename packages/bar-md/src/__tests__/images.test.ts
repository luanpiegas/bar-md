import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import { mkdtempSync, rmSync, mkdirSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { imageRoutes } from "../server/routes/images.js";
import type { ResolvedConfig } from "../config/loader.js";

interface UploadResponse {
  url: string;
  name: string;
}

interface ListResponse {
  images: { name: string; url: string; size: number }[];
}

interface ErrorResponse {
  error: string;
}

let tmpDir: string;
let cfg: ResolvedConfig;

beforeEach(() => {
  tmpDir = mkdtempSync(join(tmpdir(), "bar-images-"));
  mkdirSync(join(tmpDir, "public", "images"), { recursive: true });

  cfg = {
    projectRoot: tmpDir,
    contentDir: join(tmpDir, "content"),
    contentGlob: "**/*.{md,mdx}",
    extensions: ["md", "mdx"],
    ssg: "none",
    bodyFont: "serif",
    images: { storage: "local", dir: join(tmpDir, "public/images"), urlPrefix: "/images" },
    preview: { provider: "static" },
  };
});

afterEach(() => {
  rmSync(tmpDir, { recursive: true, force: true });
});

function formData(filename: string, mimeType: string, content: string): FormData {
  const fd = new FormData();
  fd.append("image", new Blob([content], { type: mimeType }), filename);
  return fd;
}

describe("imageRoutes", () => {
  it("uploads an image", async () => {
    const app = imageRoutes(cfg);
    const res = await app.request("/upload", {
      method: "POST",
      body: formData("photo.png", "image/png", "fake-png-data"),
    });
    expect(res.status).toBe(200);
    const data: UploadResponse = await res.json() as UploadResponse;
    expect(data.url).toMatch(/^\/images\//);
    expect(data.name).toBe("photo.png");
  });

  it("rejects non-image files", async () => {
    const app = imageRoutes(cfg);
    const res = await app.request("/upload", {
      method: "POST",
      body: formData("script.js", "text/javascript", "console.log(1)"),
    });
    expect(res.status).toBe(400);
    const data: ErrorResponse = await res.json() as ErrorResponse;
    expect(data.error).toContain("must be an image");
  });

  it("rejects missing file", async () => {
    const app = imageRoutes(cfg);
    const fd = new FormData();
    fd.append("image", "");
    const res = await app.request("/upload", {
      method: "POST",
      body: fd,
    });
    expect(res.status).toBe(400);
  });

  it("lists uploaded images", async () => {
    const app = imageRoutes(cfg);
    await app.request("/upload", {
      method: "POST",
      body: formData("a.png", "image/png", "data-a"),
    });
    await app.request("/upload", {
      method: "POST",
      body: formData("b.png", "image/png", "data-b"),
    });
    const res = await app.request("/list");
    const data: ListResponse = await res.json() as ListResponse;
    expect(data.images).toHaveLength(2);
  });

  it("deletes an image", async () => {
    const app = imageRoutes(cfg);
    const upload = await app.request("/upload", {
      method: "POST",
      body: formData("delete-me.png", "image/png", "data"),
    });
    const { name } = await upload.json() as UploadResponse;

    const del = await app.request("/delete", {
      method: "POST",
      body: JSON.stringify({ name }),
      headers: { "Content-Type": "application/json" },
    });
    expect(del.status).toBe(200);

    const list = await app.request("/list");
    const data: ListResponse = await list.json() as ListResponse;
    expect(data.images).toHaveLength(0);
  });
});
