import { type FrontmatterData, parseFrontmatter } from "./frontmatter.js";

export type CheckStatus = "pass" | "warn" | "fail";

export interface SeoCheck {
  id: string;
  label: string;
  status: CheckStatus;
  detail: string;
}

export interface SeoResult {
  score: number;
  checks: SeoCheck[];
}

const STOPWORDS = new Set([
  "the", "a", "an", "and", "or", "but", "in", "on", "at", "to", "for",
  "of", "with", "by", "from", "is", "are", "was", "were", "be", "been",
  "being", "have", "has", "had", "do", "does", "did", "will", "would",
  "could", "should", "may", "might", "must", "can", "this", "that",
  "these", "those", "i", "you", "he", "she", "it", "we", "they",
]);

/** Analyze a markdown document for core on-page SEO metrics. */
export function analyzeSeo(
  content: string,
  frontmatter: FrontmatterData,
  frontmatterSchema: { name: string; role?: string }[],
): SeoResult {
  const { body } = parseFrontmatter(content);
  const checks: SeoCheck[] = [];

  // Find field values by role
  const titleField = frontmatterSchema.find((f) => f.role === "title");
  const descField = frontmatterSchema.find((f) => f.role === "description");
  const title = titleField ? String(frontmatter[titleField.name] ?? "") : String(frontmatter["title"] ?? "");
  const description = descField ? String(frontmatter[descField.name] ?? "") : String(frontmatter["description"] ?? "");

  // Derive slug from filename or title
  const slug = deriveSlug(title);

  // Extract focus keyword (first significant word in title)
  const focusKeyword = extractFocusKeyword(title);

  // === Title length (50-60 chars ideal) ===
  if (!title || title === "Untitled") {
    checks.push({
      id: "title",
      label: "Title",
      status: "fail",
      detail: "No title set",
    });
  } else if (title.length < 30) {
    checks.push({
      id: "title",
      label: "Title",
      status: "warn",
      detail: `"${title}" is ${title.length} chars — aim for 50–60`,
    });
  } else if (title.length > 65) {
    checks.push({
      id: "title",
      label: "Title",
      status: "warn",
      detail: `"${title.slice(0, 40)}…" is ${title.length} chars — aim for 50–60`,
    });
  } else {
    checks.push({
      id: "title",
      label: "Title",
      status: "pass",
      detail: `${title.length} chars`,
    });
  }

  // === Meta description (120-160 chars ideal) ===
  if (!description) {
    checks.push({
      id: "description",
      label: "Meta description",
      status: "fail",
      detail: "No description set",
    });
  } else if (description.length < 80) {
    checks.push({
      id: "description",
      label: "Meta description",
      status: "warn",
      detail: `${description.length} chars — aim for 120–160`,
    });
  } else if (description.length > 170) {
    checks.push({
      id: "description",
      label: "Meta description",
      status: "warn",
      detail: `${description.length} chars — aim for 120–160`,
    });
  } else {
    checks.push({
      id: "description",
      label: "Meta description",
      status: "pass",
      detail: `${description.length} chars`,
    });
  }

  // === Slug quality ===
  const slugChecks = checkSlug(slug);
  checks.push(slugChecks);

  // === Heading hierarchy ===
  const headingChecks = checkHeadings(body);
  checks.push(headingChecks);

  // === Focus keyword in title ===
  if (focusKeyword && title.toLowerCase().includes(focusKeyword)) {
    checks.push({
      id: "keyword-title",
      label: "Keyword in title",
      status: "pass",
      detail: `"${focusKeyword}" found in title`,
    });
  } else if (focusKeyword) {
    checks.push({
      id: "keyword-title",
      label: "Keyword in title",
      status: "fail",
      detail: `"${focusKeyword}" not in title`,
    });
  }

  // === Focus keyword in first paragraph ===
  const firstPara = getFirstParagraph(body);
  if (focusKeyword && firstPara) {
    if (firstPara.toLowerCase().includes(focusKeyword)) {
      checks.push({
        id: "keyword-para",
        label: "Keyword in first paragraph",
        status: "pass",
        detail: `"${focusKeyword}" found in opening`,
      });
    } else {
      checks.push({
        id: "keyword-para",
        label: "Keyword in first paragraph",
        status: "warn",
        detail: `"${focusKeyword}" not in first paragraph`,
      });
    }
  }

  // === Focus keyword in an H2 ===
  if (focusKeyword) {
    const h2s = extractHeadings(body, 2);
    const found = h2s.some((h) => h.toLowerCase().includes(focusKeyword));
    if (found) {
      checks.push({
        id: "keyword-h2",
        label: "Keyword in a heading",
        status: "pass",
        detail: `"${focusKeyword}" found in an H2`,
      });
    } else {
      checks.push({
        id: "keyword-h2",
        label: "Keyword in a heading",
        status: "warn",
        detail: `"${focusKeyword}" not in any H2`,
      });
    }
  }

  // === Focus keyword in slug ===
  if (focusKeyword && slug) {
    if (slug.includes(focusKeyword.replace(/\s+/g, "-"))) {
      checks.push({
        id: "keyword-slug",
        label: "Keyword in slug",
        status: "pass",
        detail: `"${focusKeyword}" in slug`,
      });
    } else {
      checks.push({
        id: "keyword-slug",
        label: "Keyword in slug",
        status: "warn",
        detail: `"${focusKeyword}" not in slug`,
      });
    }
  }

  // === Links ===
  const links = extractLinks(body);
  const internal = links.filter((l) => l.startsWith("/") || l.startsWith("#")).length;
  const external = links.filter((l) => l.startsWith("http")).length;

  if (internal > 0) {
    checks.push({
      id: "internal-links",
      label: "Internal links",
      status: "pass",
      detail: `${internal} internal link${internal > 1 ? "s" : ""}`,
    });
  } else {
    checks.push({
      id: "internal-links",
      label: "Internal links",
      status: "warn",
      detail: "No internal links — add some to connect posts",
    });
  }

  if (external > 0) {
    checks.push({
      id: "external-links",
      label: "External links",
      status: "pass",
      detail: `${external} external link${external > 1 ? "s" : ""}`,
    });
  } else {
    checks.push({
      id: "external-links",
      label: "External links",
      status: "warn",
      detail: "No external links — cite sources where relevant",
    });
  }

  // === Image alt-text coverage ===
  const images = extractImages(body);
  if (images.length === 0) {
    checks.push({
      id: "images",
      label: "Images",
      status: "warn",
      detail: "No images in this post",
    });
  } else {
    const missingAlt = images.filter((alt) => !alt.trim());
    if (missingAlt.length === 0) {
      checks.push({
        id: "images",
        label: "Image alt text",
        status: "pass",
        detail: `All ${images.length} image${images.length > 1 ? "s" : ""} have alt text`,
      });
    } else {
      checks.push({
        id: "images",
        label: "Image alt text",
        status: "fail",
        detail: `${missingAlt.length} of ${images.length} image${images.length > 1 ? "s" : ""} missing alt text`,
      });
    }
  }

  // === Word count ===
  const words = countBodyWords(body);
  if (words >= 300) {
    checks.push({
      id: "wordcount",
      label: "Word count",
      status: "pass",
      detail: `${words.toLocaleString()} words`,
    });
  } else {
    checks.push({
      id: "wordcount",
      label: "Word count",
      status: "warn",
      detail: `${words} words — aim for 300+ for SEO`,
    });
  }

  // Calculate score
  const passCount = checks.filter((c) => c.status === "pass").length;
  const warnCount = checks.filter((c) => c.status === "warn").length;
  const failCount = checks.filter((c) => c.status === "fail").length;
  const total = checks.length;
  const score = Math.round(((passCount + warnCount * 0.5) / total) * 100);

  return { score, checks };
}

function deriveSlug(title: string): string {
  if (!title) return "";
  return title
    .toLowerCase()
    .replace(/[^\w\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function extractFocusKeyword(title: string): string {
  if (!title) return "";
  const words = title.toLowerCase().split(/\s+/);
  for (const word of words) {
    const cleaned = word.replace(/[^\w]/g, "");
    if (cleaned.length > 3 && !STOPWORDS.has(cleaned)) {
      return cleaned;
    }
  }
  return "";
}

function checkSlug(slug: string): SeoCheck {
  if (!slug) {
    return { id: "slug", label: "Slug", status: "fail", detail: "No slug derivable" };
  }
  if (slug.length > 75) {
    return { id: "slug", label: "Slug", status: "warn", detail: `${slug.length} chars — keep under 75` };
  }
  if (/[^a-z0-9-]/.test(slug)) {
    return { id: "slug", label: "Slug", status: "warn", detail: "Contains non-lowercase/hyphen chars" };
  }
  const words = slug.split("-").filter(Boolean);
  const stopwordCount = words.filter((w) => STOPWORDS.has(w)).length;
  if (stopwordCount > words.length / 2) {
    return { id: "slug", label: "Slug", status: "warn", detail: "Too many stopwords in slug" };
  }
  return { id: "slug", label: "Slug", status: "pass", detail: slug };
}

function checkHeadings(body: string): SeoCheck {
  const headings: { level: number; text: string }[] = [];
  const lines = body.split("\n");
  for (const line of lines) {
    const match = line.match(/^(#{1,6})\s+(.+)$/);
    if (match) {
      headings.push({ level: match[1]!.length, text: match[2] ?? "" });
    }
  }

  if (headings.length === 0) {
    return { id: "headings", label: "Headings", status: "warn", detail: "No headings in body" };
  }

  const h1Count = headings.filter((h) => h.level === 1).length;
  if (h1Count > 1) {
    return { id: "headings", label: "Heading hierarchy", status: "fail", detail: `${h1Count} H1s — use only one` };
  }

  // Check for skipped levels (e.g., H2 → H4)
  for (let i = 1; i < headings.length; i++) {
    const prev = headings[i - 1]!;
    const curr = headings[i]!;
    if (curr.level > prev.level + 1) {
      return {
        id: "headings",
        label: "Heading hierarchy",
        status: "warn",
        detail: `Skipped from H${prev.level} to H${curr.level}`,
      };
    }
  }

  return {
    id: "headings",
    label: "Heading hierarchy",
    status: "pass",
    detail: `${headings.length} heading${headings.length > 1 ? "s" : ""}, no skips`,
  };
}

function extractHeadings(body: string, level: number): string[] {
  const results: string[] = [];
  const prefix = "#".repeat(level);
  for (const line of body.split("\n")) {
    const match = line.match(new RegExp(`^${prefix}\\s+(.+)$`));
    if (match) results.push(match[1] ?? "");
  }
  return results;
}

function getFirstParagraph(body: string): string {
  const lines = body.split("\n");
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed && !trimmed.startsWith("#") && !trimmed.startsWith("!") && !trimmed.startsWith(">") && !trimmed.startsWith("-") && !trimmed.startsWith("```")) {
      return trimmed;
    }
  }
  return "";
}

function extractLinks(body: string): string[] {
  const links: string[] = [];
  const regex = /\[([^\]]*)\]\(([^)]+)\)/g;
  let match;
  while ((match = regex.exec(body)) !== null) {
    links.push(match[2] ?? "");
  }
  return links;
}

function extractImages(body: string): string[] {
  const alts: string[] = [];
  const regex = /!\[([^\]]*)\]\([^)]+\)/g;
  let match;
  while ((match = regex.exec(body)) !== null) {
    alts.push(match[1] ?? "");
  }
  return alts;
}

function countBodyWords(body: string): number {
  const cleaned = body
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`[^`]+`/g, " ")
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^>\s+/gm, "")
    .replace(/^[-*+]\s+/gm, "")
    .replace(/^\d+\.\s+/gm, "")
    .replace(/<[^>]+>/g, " ");
  return cleaned.trim().split(/\s+/).filter(Boolean).length;
}
