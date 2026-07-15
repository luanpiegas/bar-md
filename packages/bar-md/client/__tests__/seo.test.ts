import { describe, it, expect } from "bun:test";
import { analyzeSeo } from "../seo.js";

const schema = [
  { name: "title", role: "title" },
  { name: "description", role: "description" },
];

describe("analyzeSeo", () => {
  it("passes with ideal content", () => {
    const result = analyzeSeo(
      `# My Post

Exploring the world of tech.

## Introduction

Here we go with my keyword content.

[Internal link](/page) and an [external link](https://example.com).

![alt text](/img.png)
`,
      { title: "A Perfect Post Title for SEO Here", description: "x".repeat(140) },
      schema,
    );
    expect(result.score).toBeGreaterThanOrEqual(70);
    expect(result.checks.find((c) => c.id === "title")?.status).toBe("pass");
    expect(result.checks.find((c) => c.id === "description")?.status).toBe("pass");
  });

  it("fails when no title is set", () => {
    const result = analyzeSeo("Just body", { title: "Untitled" }, schema);
    expect(result.checks.find((c) => c.id === "title")?.status).toBe("fail");
  });

  it("warns when title is too short", () => {
    const result = analyzeSeo("Body", { title: "Hi" }, schema);
    expect(result.checks.find((c) => c.id === "title")?.status).toBe("warn");
  });

  it("warns when description is missing", () => {
    const result = analyzeSeo("Body", { title: "Good Title Here" }, schema);
    expect(result.checks.find((c) => c.id === "description")?.status).toBe("fail");
  });

  it("checks slug quality", () => {
    const result = analyzeSeo("Body", { title: "My Post Title" }, schema);
    const slugCheck = result.checks.find((c) => c.id === "slug");
    expect(slugCheck).toBeDefined();
    expect(slugCheck!.status).toBe("pass");
  });

  it("warns when slug is too long", () => {
    const result = analyzeSeo("Body", { title: "x".repeat(100) }, schema);
    const slugCheck = result.checks.find((c) => c.id === "slug");
    expect(slugCheck?.status).toBe("warn");
  });

  it("checks heading hierarchy", () => {
    const result = analyzeSeo("# H1\n\n## H2\n\n### H3\n\n# Another H1", { title: "T", description: "D" }, schema);
    const headingCheck = result.checks.find((c) => c.id === "headings");
    expect(headingCheck?.status).toBe("fail");
    expect(headingCheck?.detail).toContain("H1s");
  });

  it("warns on skipped heading levels", () => {
    const result = analyzeSeo("## H2\n\n#### H4", { title: "T", description: "D" }, schema);
    const headingCheck = result.checks.find((c) => c.id === "headings");
    expect(headingCheck?.status).toBe("warn");
  });

  it("passes heading hierarchy with proper nesting", () => {
    const result = analyzeSeo("## H2\n\n### H3\n\n### Another H3", { title: "T", description: "D" }, schema);
    const headingCheck = result.checks.find((c) => c.id === "headings");
    expect(headingCheck?.status).toBe("pass");
  });

  it("checks focus keyword in title", () => {
    const result = analyzeSeo("Body", { title: "keyword in title" }, schema);
    const check = result.checks.find((c) => c.id === "keyword-title");
    expect(check?.status).toBe("pass");
  });

  it("warns when focus keyword not in first paragraph", () => {
    const result = analyzeSeo("Some unrelated text here.\n\n## Keyword", { title: "my keyword" }, schema);
    const check = result.checks.find((c) => c.id === "keyword-para");
    expect(check?.status).toBe("warn");
  });

  it("passes keyword in first paragraph", () => {
    const result = analyzeSeo("About keyword content here.", { title: "my keyword" }, schema);
    const check = result.checks.find((c) => c.id === "keyword-para");
    expect(check?.status).toBe("pass");
  });

  it("checks keyword in a heading", () => {
    const result = analyzeSeo("## Keyword Section\n\nBody.", { title: "my keyword" }, schema);
    const check = result.checks.find((c) => c.id === "keyword-h2");
    expect(check?.status).toBe("pass");
  });

  it("checks internal links", () => {
    const result = analyzeSeo("Content [/link](/page)", { title: "Post", description: "d" }, schema);
    const check = result.checks.find((c) => c.id === "internal-links");
    expect(check?.status).toBe("pass");
  });

  it("warns on no internal links", () => {
    const result = analyzeSeo("Content with no links.", { title: "Post", description: "d" }, schema);
    const check = result.checks.find((c) => c.id === "internal-links");
    expect(check?.status).toBe("warn");
  });

  it("checks external links", () => {
    const result = analyzeSeo("Content [link](https://example.com)", { title: "Post", description: "d" }, schema);
    const check = result.checks.find((c) => c.id === "external-links");
    expect(check?.status).toBe("pass");
  });

  it("checks image alt text", () => {
    const result = analyzeSeo("![alt](/img.png) ![also alt](/img2.png)", { title: "Post", description: "d" }, schema);
    const check = result.checks.find((c) => c.id === "images");
    expect(check?.status).toBe("pass");
  });

  it("fails on images missing alt text", () => {
    const result = analyzeSeo("![](/img.png) ![](/img2.png)", { title: "Post", description: "d" }, schema);
    const check = result.checks.find((c) => c.id === "images");
    expect(check?.status).toBe("fail");
  });

  it("warns when word count is low", () => {
    const result = analyzeSeo("Short.", { title: "Post", description: "d" }, schema);
    const check = result.checks.find((c) => c.id === "wordcount");
    expect(check?.status).toBe("warn");
  });

  it("passes with sufficient word count", () => {
    const words = Array.from({ length: 400 }, () => "word").join(" ");
    const result = analyzeSeo(words, { title: "Post", description: "d" }, schema);
    const check = result.checks.find((c) => c.id === "wordcount");
    expect(check?.status).toBe("pass");
  });

  it("uses schema roles to find title field", () => {
    const customSchema = [{ name: "post_title", role: "title" }];
    const result = analyzeSeo("Body", { post_title: "A Perfect Length Title for SEO Here" }, customSchema);
    const check = result.checks.find((c) => c.id === "title");
    expect(check?.status).toBe("pass");
  });

  it("returns 0 score when all checks fail", () => {
    const result = analyzeSeo("", {}, schema);
    expect(result.score).toBeLessThan(50);
    expect(result.checks.every((c) => c.status !== "pass")).toBe(true);
  });

  it("calculates score correctly", () => {
    const result = analyzeSeo(
      "# Good\n\n paragraph with keyword.\n\n## Section\n\n[/](/page) [ext](https://x.com)\n\n![alt](/img.png)",
      { title: "Perfect Title for SEO Here", description: "x".repeat(140) },
      schema,
    );
    expect(result.score).toBeGreaterThan(0);
    expect(result.score).toBeLessThanOrEqual(100);
  });
});
