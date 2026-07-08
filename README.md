# md-editor

A local, framework-agnostic markdown editor for static site generator blogs.
Run a UI locally to create or edit `.md` / `.mdx` posts in your Astro, Hugo,
Eleventy, or Next.js project, then push the files to git as usual.

## Why

Static site generators are great for shipping, but the writing experience is
usually a plain text file and a terminal. `md-editor` gives you a focused,
local UI with live preview, frontmatter form, SEO checks, image uploads, and
embed insertion — without changing your project or adding runtime dependencies.

## Install

```sh
bun add -d @md-editor/cli
```

## Quick start

From your project root:

```sh
# Open the most recent post
npx md-editor

# Edit a specific file
npx md-editor edit src/content/blog/my-post.md

# Create a new post (scaffolded from your frontmatter schema)
npx md-editor new src/content/blog/new-post.md

# List posts
npx md-editor list

# Scaffold a config file
npx md-editor init
```

The CLI starts a local server at `http://127.0.0.1:3000/?token=<random>` and
opens the editor in your browser. It auto-detects your SSG from project files.

## Features

- **CodeMirror 6 editor** with markdown syntax highlighting and fenced code
  block support (80+ languages)
- **Live preview** — iframes your project's dev server (e.g. `astro dev`) so
  you see the real rendered result with your actual styling, HMR included
- **Frontmatter form** — schema-driven visual form for YAML metadata (title,
  description, date, tags, draft, etc.) with raw YAML toggle
- **SEO panel** — core on-page SEO checks: title length, meta description,
  slug quality, heading hierarchy, focus keyword coverage, link counts,
  image alt-text, word count
- **Image uploads** — drag-drop, paste, or file picker. Writes to your
  project's `public/images/` (or configurable). Pluggable storage provider
  interface for S3/Cloudinary later
- **Embed insertion** — paste a YouTube/Spotify/Twitter URL, auto-detects the
  type and inserts the right syntax (MDX components for Astro, shortcodes for
  Hugo, raw HTML fallback)
- **Dark/light theme** — B/W minimalist, persisted, respects
  `prefers-color-scheme`
- **Command palette** — `Cmd+K` / `Ctrl+K` for quick actions
- **Autosave** — debounced save to disk with status indicator
- **External sync** — file watcher reloads content if changed externally
- **Word count + reading time** — live, excludes frontmatter

## Configuration

Create `md-editor.config.ts` in your project root (or run `md-editor init`):

```ts
import { defineConfig } from "@md-editor/cli/config";

export default defineConfig({
  ssg: "astro",                          // auto-detected if omitted
  contentDir: "src/content/blog",        // where your posts live
  contentGlob: "**/*.{md,mdx}",          // glob for post files
  bodyFont: "serif",                     // serif | sans | mono
  images: {
    storage: "local",                    // "local" (v1) or custom provider
    dir: "public/images",                // where to write uploaded images
    urlPrefix: "/images",                // URL prefix that maps to that dir
  },
  preview: {
    provider: "astro",                   // auto | astro | static
    attachUrl: "http://localhost:4321",  // attach to running dev server
    port: 4321,                          // or spawn on this port
  },
  frontmatter: [
    { name: "title", type: "string", required: true, role: "title" },
    { name: "description", type: "text", role: "description" },
    { name: "pubDate", type: "date", required: true },
    { name: "tags", type: "tags", default: [] },
    { name: "draft", type: "boolean", default: false },
  ],
});
```

### Frontmatter field types

| Type       | UI element                  |
|------------|-----------------------------|
| `string`   | Single-line text input      |
| `text`     | Multi-line textarea         |
| `date`     | Date picker (`YYYY-MM-DD`)  |
| `datetime` | Datetime picker             |
| `boolean`  | Checkbox                    |
| `tags`     | Tag chips (Enter to add)    |
| `select`   | Dropdown (requires `options`)|
| `image`    | URL text input              |

### Frontmatter field roles

Mark fields for SEO checks:

- `role: "title"` — used for title length check
- `role: "description"` — used for meta description check
- `role: "slug"` — used for slug quality check
- `role: "cover"` — marks the cover image field

## SSG support

| SSG       | Auto-detect              | Preview     | Frontmatter defaults |
|-----------|--------------------------|-------------|----------------------|
| Astro     | `astro.config.*`         | `astro dev` | title, description, pubDate, tags, draft, author, cover |
| Hugo      | `hugo.toml` / `config.toml` | Static render | title, description, date, draft, tags, categories, cover |
| Eleventy  | `eleventy.config.*`      | Static render | title, description, date, tags, draft |
| Next.js   | `next.config.*`          | Static render | title, description, date, tags, draft |

## Keyboard shortcuts

| Shortcut       | Action              |
|----------------|---------------------|
| `Cmd/Ctrl+K`   | Command palette     |
| `Cmd/Ctrl+Shift+L` | Toggle theme    |
| `Cmd/Ctrl+Shift+E` | Editor only    |
| `Cmd/Ctrl+Shift+S` | Split view     |
| `Cmd/Ctrl+Shift+P` | Preview only   |

## Architecture

```
packages/md-editor/
├── src/
│   ├── cli/              # CLI entry point (edit, new, list, init)
│   ├── server/           # Hono server: file API, image API, preview API, WebSocket
│   ├── config/           # Config loader + SSG auto-detection
│   ├── providers/
│   │   ├── storage/      # StorageProvider interface + LocalStorageProvider
│   │   └── preview/      # PreviewProvider interface + Astro/Static providers
│   └── index.ts
├── client/               # Vite-built editor UI
│   ├── main.ts           # App entry
│   ├── editor.ts         # CodeMirror 6 setup
│   ├── frontmatter.ts    # YAML parse/serialize
│   ├── frontmatter-form.ts # Schema-driven form
│   ├── seo.ts            # SEO analyzer
│   ├── seo-panel.ts      # SEO checklist UI
│   ├── insert.ts         # Image upload, code block, embed insert
│   ├── command-palette.ts # Cmd+K palette
│   ├── api.ts            # API client
│   ├── ws.ts             # WebSocket client
│   └── styles/           # B/W minimalist theme
└── dist/                 # Built output (client + CLI)
```

## Development

```sh
bun install
bun run dev          # editor + vite + astro dev together
bun run build        # build client + server → dist/
bun run typecheck    # tsc for server + client
```

## License

MIT
