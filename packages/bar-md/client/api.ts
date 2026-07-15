import type { ServerConfig, FileContent, FileEntry, SaveResponse } from "../src/server/types.js";

function getToken(): string {
  const fromWindow = (window as any).__MD_EDITOR_TOKEN__ as string | undefined;
  if (fromWindow) return fromWindow;
  const params = new URLSearchParams(location.search);
  return params.get("token") ?? "";
}

const token = getToken();

function apiUrl(path: string): string {
  return `${path}?token=${encodeURIComponent(token)}`;
}

async function postJson<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(apiUrl(path), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Editor-Token": token,
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error((err as { error: string }).error ?? "request failed");
  }
  return res.json() as Promise<T>;
}

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(apiUrl(path), {
    headers: { "X-Editor-Token": token },
  });
  if (!res.ok) {
    throw new Error(`request failed: ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getConfig: () => getJson<ServerConfig>("/api/config"),

  listFiles: () => getJson<{ files: FileEntry[] }>("/api/files/list"),

  readFile: (path: string) => postJson<FileContent>("/api/files/read", { path }),

  saveFile: (path: string, content: string) =>
    postJson<SaveResponse>("/api/files/save", { path, content }),

  createFile: (path: string, content: string) =>
    postJson<FileContent>("/api/files/create", { path, content }),

  getPreviewUrl: (path: string) =>
    postJson<{ url: string | null; provider: string; available: boolean }>("/api/preview/url", { path }),

  renderPreview: (path: string) =>
    postJson<{ html: string }>("/api/preview/render", { path }),

  uploadImage: async (file: File): Promise<{ url: string; name: string }> => {
    const formData = new FormData();
    formData.append("image", file);
    const res = await fetch(apiUrl("/api/images/upload"), {
      method: "POST",
      headers: { "X-Editor-Token": token },
      body: formData,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error((err as { error: string }).error ?? "upload failed");
    }
    return res.json() as Promise<{ url: string; name: string }>;
  },

  listImages: () => getJson<{ images: { name: string; url: string; size: number }[] }>("/api/images/list"),

  deleteImage: (name: string) =>
    postJson<{ deleted: boolean }>("/api/images/delete", { name }),
};
