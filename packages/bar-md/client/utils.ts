/** Split frontmatter (YAML) from markdown body. */
export function splitFrontmatter(content: string): { frontmatter: string; body: string } {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (match) {
    return {
      frontmatter: match[1] ?? "",
      body: content.slice(match[0].length),
    };
  }
  return { frontmatter: "", body: content };
}

/** Count words in the markdown body (excluding frontmatter). */
export function countWords(text: string): number {
  const { body } = splitFrontmatter(text);
  // Strip markdown syntax to count actual prose words
  const cleaned = body
    .replace(/```[\s\S]*?```/g, " ") // code blocks
    .replace(/`[^`]+`/g, " ") // inline code
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, " ") // images
    .replace(/\[([^\]]*)\]\([^)]+\)/g, "$1") // links → keep text
    .replace(/^#{1,6}\s+/gm, "") // headers
    .replace(/^>\s+/gm, "") // blockquotes
    .replace(/^[-*+]\s+/gm, "") // list markers
    .replace(/^\d+\.\s+/gm, "") // numbered list
    .replace(/\*\*([^*]+)\*\*/g, "$1") // bold
    .replace(/\*([^*]+)\*/g, "$1") // italic
    .replace(/<[^>]+>/g, " "); // HTML tags
  const words = cleaned.trim().split(/\s+/).filter(Boolean);
  return words.length;
}

/** Estimate reading time in minutes at 200 wpm. */
export function readingTime(wordCount: number): number {
  return Math.max(1, Math.ceil(wordCount / 200));
}
