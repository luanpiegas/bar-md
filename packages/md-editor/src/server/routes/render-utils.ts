/** Utilities for the static preview renderer. */

/** Split frontmatter (YAML) from markdown body. */
export function splitFrontmatterRaw(content: string): { frontmatter: string; body: string } {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (match) {
    return {
      frontmatter: match[1] ?? "",
      body: content.slice(match[0].length),
    };
  }
  return { frontmatter: "", body: content };
}

/** Extract the title from frontmatter or first H1. */
export function parseTitle(content: string): string {
  const { frontmatter, body } = splitFrontmatterRaw(content);

  // Try frontmatter title field
  const titleMatch = frontmatter.match(/^title:\s*["']?(.+?)["']?\s*$/m);
  if (titleMatch?.[1]) return titleMatch[1];

  // Try first H1
  const h1Match = body.match(/^#\s+(.+)$/m);
  if (h1Match?.[1]) return h1Match[1];

  return "Untitled";
}
