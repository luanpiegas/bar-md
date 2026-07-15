import { defineConfig } from "vite";
import { resolve } from "path";

export default defineConfig({
  root: resolve(__dirname, "client"),
  build: {
    outDir: resolve(__dirname, "dist/client"),
    emptyOutDir: true,
    target: "es2022",
  },
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      "/api/": "http://localhost:3000",
      "/ws": {
        target: "ws://localhost:3000",
        ws: true,
        bypass(req) {
          // Don't proxy static file requests (like /ws.ts)
          if (req.url.includes(".")) return req.url;
        },
      },
    },
  },
  preview: {
    port: 5173,
  },
});
