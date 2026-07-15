import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import { mkdtempSync, rmSync, mkdirSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { LocalStorageProvider } from "../providers/storage/local.js";

let tmpDir: string;
let provider: LocalStorageProvider;

beforeEach(() => {
  tmpDir = mkdtempSync(join(tmpdir(), "bar-storage-"));
  mkdirSync(join(tmpDir, "uploads"), { recursive: true });
  provider = new LocalStorageProvider({ dir: join(tmpDir, "uploads"), urlPrefix: "/uploads" });
});

afterEach(() => {
  rmSync(tmpDir, { recursive: true, force: true });
});

describe("LocalStorageProvider", () => {
  it("saves a file and returns url and name", async () => {
    const result = await provider.save({
      filename: "photo.png",
      data: new Uint8Array([1, 2, 3]),
      mimeType: "image/png",
    });
    expect(result.url).toBe("/uploads/photo.png");
    expect(result.name).toBe("photo.png");
  });

  it("sanitizes filenames", async () => {
    const result = await provider.save({
      filename: "../dangerous/file name!.png",
      data: new Uint8Array([1]),
      mimeType: "image/png",
    });
    expect(result.name).not.toContain("..");
    expect(result.name).not.toContain(" ");
    expect(result.name).not.toContain("!");
  });

  it("generates unique names on conflict", async () => {
    await provider.save({ filename: "same.png", data: new Uint8Array([1]), mimeType: "image/png" });
    const result = await provider.save({ filename: "same.png", data: new Uint8Array([2]), mimeType: "image/png" });
    expect(result.name).toBe("same-1.png");
  });

  it("lists saved files", async () => {
    await provider.save({ filename: "a.png", data: new Uint8Array([1]), mimeType: "image/png" });
    await provider.save({ filename: "b.png", data: new Uint8Array([2]), mimeType: "image/png" });
    const entries = await provider.list();
    expect(entries).toHaveLength(2);
    expect(entries[0]!.url).toBe("/uploads/a.png");
  });

  it("deletes a file", async () => {
    const { name } = await provider.save({ filename: "del.png", data: new Uint8Array([1]), mimeType: "image/png" });
    await provider.delete(name);
    const entries = await provider.list();
    expect(entries).toHaveLength(0);
  });

  it("handles delete of non-existent file gracefully", async () => {
    await expect(provider.delete("nope.png")).resolves.toBeUndefined();
  });

  it("returns empty list when dir does not exist", async () => {
    const p = new LocalStorageProvider({ dir: join(tmpDir, "nonexistent"), urlPrefix: "/imgs" });
    const entries = await p.list();
    expect(entries).toEqual([]);
  });
});
