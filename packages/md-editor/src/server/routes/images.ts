import { Hono } from "hono";
import { resolve, join } from "node:path";
import type { ResolvedConfig } from "../../config/loader.js";
import type { StorageProvider } from "../../providers/storage/types.js";
import { LocalStorageProvider } from "../../providers/storage/local.js";

export function imageRoutes(cfg: ResolvedConfig): Hono {
  const api = new Hono();
  const provider = createStorageProvider(cfg);

  // Upload an image (multipart form data: file field "image")
  api.post("/upload", async (c) => {
    const formData = await c.req.formData();
    const file = formData.get("image");

    if (!file || !(file instanceof File)) {
      return c.json({ error: "no image file provided" }, 400);
    }

    // Validate it's an image
    if (!file.type.startsWith("image/")) {
      return c.json({ error: "file must be an image" }, 400);
    }

    // Size limit: 10MB
    if (file.size > 10 * 1024 * 1024) {
      return c.json({ error: "image too large (max 10MB)" }, 400);
    }

    const data = new Uint8Array(await file.arrayBuffer());
    const result = await provider.save({
      filename: file.name,
      data,
      mimeType: file.type,
    });

    return c.json(result);
  });

  // List uploaded images
  api.get("/list", async (c) => {
    const entries = await provider.list();
    return c.json({ images: entries });
  });

  // Delete an image
  api.post("/delete", async (c) => {
    const { name } = await c.req.json<{ name: string }>();
    await provider.delete(name);
    return c.json({ deleted: true });
  });

  return api;
}

function createStorageProvider(cfg: ResolvedConfig): StorageProvider {
  if (cfg.storageProvider) {
    return cfg.storageProvider;
  }

  const images = cfg.images;
  const dir = images?.dir ? resolve(cfg.projectRoot, images.dir) : join(cfg.projectRoot, "public/images");
  const urlPrefix = images?.urlPrefix ?? "/images";

  return new LocalStorageProvider({ dir, urlPrefix });
}
