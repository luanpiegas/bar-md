import { load as yamlLoad, dump as yamlDump } from "js-yaml";

export interface FrontmatterData {
  [key: string]: unknown;
}

export interface SplitContent {
  frontmatter: FrontmatterData;
  body: string;
  hasFrontmatter: boolean;
}

/** Split a markdown file into frontmatter data and body. */
export function parseFrontmatter(content: string): SplitContent {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!match) {
    return { frontmatter: {}, body: content, hasFrontmatter: false };
  }
  try {
    const data = yamlLoad(match[1] ?? "") as FrontmatterData;
    return {
      frontmatter: data ?? {},
      body: content.slice(match[0].length),
      hasFrontmatter: true,
    };
  } catch {
    return {
      frontmatter: {},
      body: content.slice(match[0].length),
      hasFrontmatter: true,
    };
  }
}

/** Serialize frontmatter data + body back into a markdown file. */
export function serializeFrontmatter(data: FrontmatterData, body: string): string {
  const hasData = Object.keys(data).length > 0;
  if (!hasData && !body.startsWith("---")) {
    return body;
  }
  const yamlStr = yamlDump(data, {
    indent: 2,
    lineWidth: 120,
    noRefs: true,
  });
  return `---\n${yamlStr}---\n${body}`;
}

/** Format a date value for a date input (YYYY-MM-DD). */
export function formatDateInput(value: unknown): string {
  if (!value) return "";
  const d = new Date(value as string);
  if (isNaN(d.getTime())) return String(value);
  return d.toISOString().slice(0, 10);
}

/** Format a date value for a datetime input (YYYY-MM-DDTHH:MM). */
export function formatDateTimeInput(value: unknown): string {
  if (!value) return "";
  const d = new Date(value as string);
  if (isNaN(d.getTime())) return String(value);
  return d.toISOString().slice(0, 16);
}

/** Format a date for YAML output (ISO date or datetime). */
export function formatDateYaml(value: string, type: "date" | "datetime"): string {
  if (!value) return "";
  if (type === "date") {
    return value.slice(0, 10);
  }
  return new Date(value).toISOString();
}
