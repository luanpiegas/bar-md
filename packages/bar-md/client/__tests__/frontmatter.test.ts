import { describe, it, expect } from "bun:test";
import { parseFrontmatter, serializeFrontmatter, formatDateInput, formatDateTimeInput, formatDateYaml } from "../frontmatter.js";

describe("parseFrontmatter", () => {
  it("parses frontmatter and body", () => {
    const result = parseFrontmatter("---\ntitle: Hello\n---\n\nBody text");
    expect(result.hasFrontmatter).toBe(true);
    expect(result.frontmatter.title).toBe("Hello");
    expect(result.body).toBe("\nBody text");
  });

  it("returns empty frontmatter when none present", () => {
    const result = parseFrontmatter("Just body text");
    expect(result.hasFrontmatter).toBe(false);
    expect(result.frontmatter).toEqual({});
    expect(result.body).toBe("Just body text");
  });

  it("handles complex YAML frontmatter", () => {
    const md = `---
title: My Post
tags:
  - a
  - b
draft: true
---

Content`;
    const result = parseFrontmatter(md);
    expect(result.frontmatter.title).toBe("My Post");
    expect(result.frontmatter.tags).toEqual(["a", "b"]);
    expect(result.frontmatter.draft).toBe(true);
  });

  it("handles malformed YAML gracefully", () => {
    const result = parseFrontmatter("---\n: invalid yaml\n---\nbody");
    expect(result.hasFrontmatter).toBe(true);
    expect(result.body).toBe("body");
  });

  it("handles windows-style line endings", () => {
    const result = parseFrontmatter("---\r\ntitle: Win\r\n---\r\n\r\nBody");
    expect(result.hasFrontmatter).toBe(true);
    expect(result.frontmatter.title).toBe("Win");
  });
});

describe("serializeFrontmatter", () => {
  it("serializes frontmatter and body", () => {
    const result = serializeFrontmatter({ title: "Hello" }, "\nBody");
    expect(result).toMatch(/^---\n/);
    expect(result).toContain("title: Hello");
    expect(result).toContain("---\n\nBody");
  });

  it("returns body unchanged if no frontmatter data", () => {
    const result = serializeFrontmatter({}, "\nBody");
    expect(result).toBe("\nBody");
  });
});

describe("formatDateInput", () => {
  it("formats date string to YYYY-MM-DD", () => {
    expect(formatDateInput("2024-01-15T10:30:00Z")).toBe("2024-01-15");
  });

  it("returns empty for null/undefined", () => {
    expect(formatDateInput(null)).toBe("");
    expect(formatDateInput(undefined)).toBe("");
  });

  it("returns value as-is if not parseable", () => {
    expect(formatDateInput("not-a-date")).toBe("not-a-date");
  });
});

describe("formatDateTimeInput", () => {
  it("formats to YYYY-MM-DDTHH:MM", () => {
    const result = formatDateTimeInput("2024-01-15T10:30:00Z");
    expect(result).toBe("2024-01-15T10:30");
  });
});

describe("formatDateYaml", () => {
  it("returns date slice for date type", () => {
    expect(formatDateYaml("2024-01-15T10:30", "date")).toBe("2024-01-15");
  });

  it("returns ISO string for datetime type", () => {
    const result = formatDateYaml("2024-01-15T10:30", "datetime");
    expect(result).toBe(new Date("2024-01-15T10:30").toISOString());
  });

  it("returns empty for empty input", () => {
    expect(formatDateYaml("", "date")).toBe("");
  });
});
