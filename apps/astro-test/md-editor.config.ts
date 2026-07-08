import { defineConfig } from "@md-editor/cli/config";

export default defineConfig({
  ssg: "astro",
  contentDir: "src/content/blog",
  contentGlob: "**/*.{md,mdx}",
  extensions: ["md", "mdx"],
  bodyFont: "serif",
  images: {
    storage: "local",
    dir: "public/images",
    urlPrefix: "/images",
  },
  preview: {
    provider: "astro",
  },
  frontmatter: [
    { name: "title", type: "string", required: true, role: "title", help: "Post title (50–60 chars ideal for SEO)." },
    { name: "description", type: "text", role: "description", help: "Meta description (120–160 chars ideal)." },
    { name: "pubDate", type: "date", required: true, help: "Publication date." },
    { name: "updatedDate", type: "date", help: "Last updated date." },
    { name: "tags", type: "tags", default: [], help: "Post tags." },
    { name: "cover", type: "image", role: "cover", help: "Cover image URL." },
    { name: "draft", type: "boolean", default: false, help: "Hide from production builds." },
    { name: "author", type: "string", default: "Anonymous", help: "Post author." },
  ],
});
