import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import { mkdtempSync, writeFileSync, rmSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { detectSSG, defaultsForSSG, validateConfig } from "../config/loader.js";
import type { MdEditorConfig } from "../config/types.js";

let tmpDir: string;

beforeEach(() => {
  tmpDir = mkdtempSync(join(tmpdir(), "bar-test-"));
});

afterEach(() => {
  rmSync(tmpDir, { recursive: true, force: true });
});

function touch(...parts: string[]) {
  const p = join(tmpDir, ...parts);
  writeFileSync(p, "", "utf-8");
}

describe("detectSSG", () => {
  it("detects astro from astro.config.mjs", () => {
    touch("astro.config.mjs");
    expect(detectSSG(tmpDir)).toBe("astro");
  });

  it("detects astro from astro.config.ts", () => {
    touch("astro.config.ts");
    expect(detectSSG(tmpDir)).toBe("astro");
  });

  it("detects astro from astro.config.js", () => {
    touch("astro.config.js");
    expect(detectSSG(tmpDir)).toBe("astro");
  });

  it("detects hugo from hugo.toml", () => {
    touch("hugo.toml");
    expect(detectSSG(tmpDir)).toBe("hugo");
  });

  it("detects hugo from config.toml containing hugo", () => {
    writeFileSync(join(tmpDir, "config.toml"), 'baseURL = "/"\ntheme = "hugo-theme"', "utf-8");
    expect(detectSSG(tmpDir)).toBe("hugo");
  });

  it("does not detect hugo from config.toml without hugo content", () => {
    writeFileSync(join(tmpDir, "config.toml"), 'title = "My Site"', "utf-8");
    expect(detectSSG(tmpDir)).not.toBe("hugo");
  });

  it("detects eleventy from eleventy.config.js", () => {
    touch("eleventy.config.js");
    expect(detectSSG(tmpDir)).toBe("eleventy");
  });

  it("detects eleventy from .eleventy.js", () => {
    touch(".eleventy.js");
    expect(detectSSG(tmpDir)).toBe("eleventy");
  });

  it("detects next from next.config.js", () => {
    touch("next.config.js");
    expect(detectSSG(tmpDir)).toBe("next");
  });

  it("returns none for unknown projects", () => {
    expect(detectSSG(tmpDir)).toBe("none");
  });

  it("detects astro when multiple configs exist", () => {
    touch("astro.config.ts");
    touch("next.config.js");
    expect(detectSSG(tmpDir)).toBe("astro");
  });
});

describe("defaultsForSSG", () => {
  it("returns astro defaults", () => {
    const defs = defaultsForSSG("astro", tmpDir);
    expect(defs.contentDir).toBe("src/content");
    expect(defs.bodyFont).toBe("serif");
    expect(defs.preview?.provider).toBe("astro");
  });

  it("returns hugo defaults", () => {
    const defs = defaultsForSSG("hugo", tmpDir);
    expect(defs.contentDir).toBe("content");
    expect(defs.extensions).toEqual(["md"]);
    expect(defs.images?.dir).toBe("static/images");
  });

  it("returns eleventy defaults", () => {
    const defs = defaultsForSSG("eleventy", tmpDir);
    expect(defs.contentDir).toBe("src");
    expect(defs.images?.dir).toBe("img");
    expect(defs.preview?.provider).toBe("static");
  });

  it("returns next defaults", () => {
    const defs = defaultsForSSG("next", tmpDir);
    expect(defs.contentDir).toBe("content");
    expect(defs.preview?.provider).toBe("static");
  });

  it("returns none defaults for unknown SSG", () => {
    const defs = defaultsForSSG("none", tmpDir);
    expect(defs.contentDir).toBe("content");
    expect(defs.bodyFont).toBe("serif");
  });

  it("includes frontmatter fields for astro", () => {
    const defs = defaultsForSSG("astro", tmpDir);
    expect(defs.frontmatter).toBeDefined();
    expect(defs.frontmatter!.find((f) => f.name === "title")?.required).toBe(true);
    expect(defs.frontmatter!.find((f) => f.name === "pubDate")).toBeDefined();
  });
});

describe("validateConfig", () => {
  it("returns no warnings for a valid config", () => {
    const cfg: MdEditorConfig = {
      ssg: "astro",
      images: { storage: "local" },
      frontmatter: [
        { name: "title", type: "string", role: "title" },
      ],
    };
    expect(validateConfig(cfg)).toEqual([]);
  });

  it("warns on unknown SSG", () => {
    const cfg = { ssg: "unknown-ssg" } as unknown as MdEditorConfig;
    const warnings = validateConfig(cfg);
    expect(warnings.some((w) => w.includes("Unknown SSG"))).toBe(true);
  });

  it("warns on non-local image storage", () => {
    const cfg = { images: { storage: "s3" } } as MdEditorConfig;
    const warnings = validateConfig(cfg);
    expect(warnings.some((w) => w.includes("not built-in"))).toBe(true);
  });

  it("warns on duplicate frontmatter field names", () => {
    const cfg: MdEditorConfig = {
      frontmatter: [
        { name: "title", type: "string" },
        { name: "title", type: "text" },
      ],
    };
    const warnings = validateConfig(cfg);
    expect(warnings.some((w) => w.includes("Duplicate"))).toBe(true);
  });

  it("warns on unknown field type", () => {
    const cfg = {
      frontmatter: [
        { name: "custom", type: "unknown-type" },
      ],
    } as unknown as MdEditorConfig;
    const warnings = validateConfig(cfg);
    expect(warnings.some((w) => w.includes("unknown type"))).toBe(true);
  });

  it("warns on unknown field role", () => {
    const cfg = {
      frontmatter: [
        { name: "foo", type: "string", role: "invalid-role" },
      ],
    } as unknown as MdEditorConfig;
    const warnings = validateConfig(cfg);
    expect(warnings.some((w) => w.includes("unknown role"))).toBe(true);
  });

  it("warns on multiple title roles", () => {
    const cfg: MdEditorConfig = {
      frontmatter: [
        { name: "title1", type: "string", role: "title" },
        { name: "title2", type: "string", role: "title" },
      ],
    };
    const warnings = validateConfig(cfg);
    expect(warnings.some((w) => w.includes('role "title"'))).toBe(true);
  });

  it("warns on missing field name", () => {
    const cfg: MdEditorConfig = {
      frontmatter: [
        { name: "", type: "string" },
      ],
    };
    const warnings = validateConfig(cfg);
    expect(warnings.some((w) => w.includes("missing name"))).toBe(true);
  });
});
