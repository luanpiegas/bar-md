import { marked } from "marked";
import type { PreviewProvider } from "./types.js";

/**
 * Fallback: renders markdown to HTML in-process when no SSG dev server is
 * available. Serves a minimal styled page so the user still gets a preview.
 *
 * This renders the current file's content directly (passed via the server),
 * rather than spawning any external process.
 */
export class StaticFallbackProvider implements PreviewProvider {
  readonly name = "static";
  private baseUrl: string | null = null;

  async start(): Promise<{ baseUrl: string }> {
    // The static provider serves rendered HTML from the editor server itself.
    // The actual rendering happens on-demand via the /api/preview/render endpoint.
    this.baseUrl = ""; // same origin as the editor server
    return { baseUrl: this.baseUrl };
  }

  async stop(): Promise<void> {}

  urlFor(filePath: string): string | null {
    // The static provider uses a server-side render endpoint
    // URL is relative: /api/preview/render?path=...&token=...
    return `__STATIC__${filePath}`;
  }

  /** Render markdown content to a full HTML page. */
  render(content: string, title: string): string {
    const { body } = splitFrontmatter(content);
    const html = marked.parse(body, { async: false }) as string;
    return `<!doctype html>
<html lang="en" data-theme="light">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(title)}</title>
<style>${STATIC_STYLE}</style>
</head>
<body>
<main class="prose">
${html}
</main>
</body>
</html>`;
  }
}

function splitFrontmatter(content: string): { frontmatter: string; body: string } {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (match) {
    return { frontmatter: match[1] ?? "", body: content.slice(match[0].length) };
  }
  return { frontmatter: "", body: content };
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

const STATIC_STYLE = `
:root { --bg:#fff; --fg:#000; --muted:#6b6b6b; --border:#e4e4e4; --code-bg:#f6f6f6; --font-body: Charter, Georgia, serif; --font-ui: system-ui, sans-serif; --font-mono: ui-monospace, monospace; --maxw: 720px; }
@media (prefers-color-scheme: dark) { :root { --bg:#000; --fg:#fff; --muted:#9a9a9a; --border:#262626; --code-bg:#161616; } }
*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
body { background: var(--bg); color: var(--fg); font-family: var(--font-body); line-height: 1.7; -webkit-font-smoothing: antialiased; }
main { max-width: var(--maxw); margin: 0 auto; padding: 3rem 1.5rem 4rem; }
h1, h2, h3 { font-family: var(--font-ui); line-height: 1.25; }
h1 { font-size: 2rem; margin: 0 0 0.5rem; }
h2 { font-size: 1.4rem; margin: 2.5rem 0 1rem; }
h3 { font-size: 1.15rem; margin: 2rem 0 0.75rem; }
p { margin: 1.25rem 0; }
a { color: var(--fg); text-decoration: underline; text-underline-offset: 2px; }
img { max-width: 100%; height: auto; }
pre { background: var(--code-bg); padding: 1rem 1.25rem; border-radius: 6px; overflow-x: auto; font-family: var(--font-mono); font-size: 0.9rem; }
code { font-family: var(--font-mono); font-size: 0.9em; }
:not(pre) > code { background: var(--code-bg); padding: 0.1em 0.35em; border-radius: 3px; }
blockquote { border-left: 2px solid var(--fg); margin: 1.5rem 0; padding: 0.25rem 0 0.25rem 1.25rem; color: var(--muted); }
ul, ol { padding-left: 1.5rem; }
li { margin: 0.4rem 0; }
hr { border: none; border-top: 1px solid var(--border); margin: 3rem 0; }
iframe { max-width: 100%; }
`;
