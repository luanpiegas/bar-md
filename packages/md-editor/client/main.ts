import { EditorView } from "@codemirror/view";
import { createEditorState, createEditorView } from "./editor.js";
import { api } from "./api.js";
import { WSClient } from "./ws.js";
import { countWords, readingTime } from "./utils.js";
import type { ServerConfig, FileContent } from "../src/server/types.js";

// === State ===
let view: EditorView | null = null;
let config: ServerConfig | null = null;
let currentFile: FileContent | null = null;
let ws: WSClient | null = null;
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let isDirty = false;
let lastSavedContent = "";
let viewMode: "editor" | "split" | "preview" = "editor";
let previewUrl: string | null = null;
let previewProvider: string | null = null;

interface Shell {
  toolbar: HTMLElement;
  editorPane: HTMLElement;
  editorInner: HTMLElement;
  previewPane: HTMLElement;
  previewFrame: HTMLIFrameElement;
  previewToolbar: HTMLElement;
  statusbar: HTMLElement;
  filenameEl: HTMLElement;
  saveStatusEl: HTMLElement;
  saveTextEl: HTMLElement;
  wordCountEl: HTMLElement;
  readingTimeEl: HTMLElement;
  viewModeBtns: Record<ViewMode, HTMLButtonElement>;
}

type ViewMode = "editor" | "split" | "preview";

// === DOM helpers ===
function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> = {},
  children: (Node | string)[] = [],
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") node.className = v;
    else if (k === "html") node.innerHTML = v;
    else node.setAttribute(k, v);
  }
  for (const child of children) {
    node.append(typeof child === "string" ? document.createTextNode(child) : child);
  }
  return node;
}

// === Theme ===
function initTheme(): void {
  const stored = localStorage.getItem("md-editor-theme");
  const pref = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const theme = stored ?? (pref ? "dark" : "light");
  document.documentElement.dataset.theme = theme;
}

function toggleTheme(): void {
  const current = document.documentElement.dataset.theme;
  const next = current === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  localStorage.setItem("md-editor-theme", next);
}

// === Icons ===
const ICONS = {
  editor: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 20h9M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>`,
  split: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="12" y1="3" x2="12" y2="21"/></svg>`,
  preview: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`,
  external: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>`,
  refresh: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>`,
};

// === UI ===
function buildShell(): Shell {
  const app = document.getElementById("app")!;

  // === Toolbar ===
  const filenameEl = el("div", { class: "toolbar-file" });

  // View mode toggle group
  const btnEditor = el("button", {
    class: "toolbar-btn view-mode-btn active",
    "data-mode": "editor",
    title: "Editor only",
    type: "button",
    html: ICONS.editor,
  });
  const btnSplit = el("button", {
    class: "toolbar-btn view-mode-btn",
    "data-mode": "split",
    title: "Split view",
    type: "button",
    html: ICONS.split,
  });
  const btnPreview = el("button", {
    class: "toolbar-btn view-mode-btn",
    "data-mode": "preview",
    title: "Preview only",
    type: "button",
    html: ICONS.preview,
  });

  const viewModeBtns: Record<ViewMode, HTMLButtonElement> = {
    editor: btnEditor,
    split: btnSplit,
    preview: btnPreview,
  };

  // Theme toggle
  const themeBtn = el("button", {
    class: "theme-toggle",
    "aria-label": "Toggle theme",
    type: "button",
  });
  themeBtn.addEventListener("click", toggleTheme);

  const toolbar = el("div", { class: "toolbar" }, [
    filenameEl,
    el("div", { class: "toolbar-actions" }, [
      el("div", { class: "view-mode-group" }, [btnEditor, btnSplit, btnPreview]),
      themeBtn,
    ]),
  ]);

  // === Editor pane ===
  const editorInner = el("div", { class: "editor-pane-inner" });
  const editorPane = el("div", { class: "editor-pane" }, [editorInner]);

  // === Preview pane ===
  const previewFrame = el("iframe", {
    class: "preview-frame",
    title: "Live preview",
    sandbox: "allow-same-origin allow-scripts allow-forms allow-popups",
  }) as HTMLIFrameElement;

  const refreshBtn = el("button", {
    class: "toolbar-btn",
    title: "Refresh preview",
    type: "button",
    html: ICONS.refresh,
  });
  const openBtn = el("button", {
    class: "toolbar-btn",
    title: "Open in browser",
    type: "button",
    html: ICONS.external,
  });
  openBtn.addEventListener("click", () => {
    if (previewUrl) window.open(previewUrl, "_blank");
  });

  const previewStatusEl = el("span", { class: "preview-status" }, ["No preview"]);

  const previewToolbar = el("div", { class: "preview-toolbar" }, [
    previewStatusEl,
    el("div", { class: "preview-toolbar-actions" }, [refreshBtn, openBtn]),
  ]);

  const previewPane = el("div", { class: "preview-pane" }, [
    previewToolbar,
    el("div", { class: "preview-frame-wrap" }, [previewFrame]),
  ]);

  // === Content area (editor + preview side by side) ===
  const contentArea = el("div", { class: "content-area" }, [editorPane, previewPane]);

  // === Status bar ===
  const saveDot = el("span", { class: "save-dot" });
  const saveTextEl = el("span", {});
  const saveStatusEl = el("div", { class: "statusbar-save saved" }, [saveDot, saveTextEl]);
  saveStatusEl.dataset.status = "saved";

  const wordCountEl = el("span", { class: "statusbar-item" }, ["0 words"]);
  const readingTimeEl = el("span", { class: "statusbar-item" }, ["1 min read"]);

  const statusbar = el("div", { class: "statusbar" }, [
    saveStatusEl,
    el("span", { class: "statusbar-spacer" }),
    wordCountEl,
    readingTimeEl,
  ]);

  app.replaceChildren(toolbar, contentArea, statusbar);

  const shell: Shell = {
    toolbar,
    editorPane,
    editorInner,
    previewPane,
    previewFrame,
    previewToolbar,
    statusbar,
    filenameEl,
    saveStatusEl,
    saveTextEl,
    wordCountEl,
    readingTimeEl,
    viewModeBtns,
  };

  // Wire view mode buttons
  for (const [mode, btn] of Object.entries(viewModeBtns)) {
    btn.addEventListener("click", () => setViewMode(mode as ViewMode, shell));
  }
  refreshBtn.addEventListener("click", () => refreshPreview(shell));

  // Restore last view mode
  const savedMode = localStorage.getItem("md-editor-view-mode") as ViewMode | null;
  if (savedMode && savedMode !== "editor") {
    setViewMode(savedMode, shell);
  }

  return shell;
}

function setViewMode(mode: ViewMode, shell: Shell): void {
  viewMode = mode;
  localStorage.setItem("md-editor-view-mode", mode);

  for (const [m, btn] of Object.entries(shell.viewModeBtns)) {
    btn.classList.toggle("active", m === mode);
  }

  const app = document.getElementById("app")!;
  app.dataset.viewMode = mode;

  if (mode === "editor") {
    shell.editorPane.style.display = "";
    shell.previewPane.style.display = "none";
  } else if (mode === "preview") {
    shell.editorPane.style.display = "none";
    shell.previewPane.style.display = "";
  } else {
    shell.editorPane.style.display = "";
    shell.previewPane.style.display = "";
  }

  if (mode === "split" || mode === "preview") {
    refreshPreview(shell);
  }

  // Focus editor when switching to editor or split
  if (mode === "editor" || mode === "split") {
    setTimeout(() => view?.focus(), 50);
  }
}

// === Preview ===
async function loadPreviewUrl(shell: Shell, filePath: string): Promise<void> {
  try {
    const result = await api.getPreviewUrl(filePath);
    previewUrl = result.url;
    previewProvider = result.provider;
    const statusEl = shell.previewToolbar.querySelector(".preview-status")!;
    if (result.available && result.url) {
      statusEl.textContent = `${result.provider}: ${shortUrl(result.url)}`;
      if (viewMode === "split" || viewMode === "preview") {
        refreshPreview(shell);
      }
    } else {
      // Try static render
      statusEl.textContent = result.provider === "static" ? "static preview" : "no preview available";
      if (result.provider === "static") {
        previewUrl = "__STATIC__" + filePath;
        if (viewMode === "split" || viewMode === "preview") {
          refreshPreview(shell);
        }
      }
    }
  } catch {
    const statusEl = shell.previewToolbar.querySelector(".preview-status")!;
    statusEl.textContent = "preview unavailable";
  }
}

function shortUrl(url: string): string {
  try {
    const u = new URL(url);
    return u.pathname + u.search;
  } catch {
    return url;
  }
}

async function refreshPreview(shell: Shell): Promise<void> {
  if (!previewUrl || !currentFile) return;

  if (previewUrl.startsWith("__STATIC__")) {
    // Static render via API
    try {
      const res = await fetch("/api/preview/render?token=" + getToken(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: currentFile.path }),
      });
      const html = await res.text();
      shell.previewFrame.srcdoc = html;
    } catch {}
  } else {
    // Iframe the dev server — reload by reassigning src
    const current = shell.previewFrame.src;
    // Use a cache-busting param to force reload (HMR may already handle this,
    // but this ensures a refresh on manual button click)
    if (current && current !== "about:blank") {
      shell.previewFrame.src = previewUrl;
    } else {
      shell.previewFrame.src = previewUrl;
    }
  }
}

function getToken(): string {
  const fromWindow = (window as any).__MD_EDITOR_TOKEN__ as string | undefined;
  if (fromWindow) return fromWindow;
  const params = new URLSearchParams(location.search);
  return params.get("token") ?? "";
}

// === Save status / stats ===
function setSaveStatus(
  statusEl: HTMLElement,
  status: "saved" | "saving" | "error",
  text: string,
): void {
  statusEl.className = `statusbar-save ${status}`;
  statusEl.dataset.status = status;
  const textEl = statusEl.querySelector("span:last-child");
  if (textEl) textEl.textContent = text;
}

function updateStats(wordCountEl: HTMLElement, readingTimeEl: HTMLElement, doc: string): void {
  const words = countWords(doc);
  const minutes = readingTime(words);
  wordCountEl.textContent = `${words.toLocaleString()} words`;
  readingTimeEl.textContent = `${minutes} min read`;
}

function updateFilename(filenameEl: HTMLElement, path: string): void {
  const name = path.split("/").pop() ?? path;
  const dir = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
  filenameEl.innerHTML = `<span class="filename">${name}</span>${dir ? `<span class="filepath">${dir}/</span>` : ""}`;
}

// === Autosave ===
function scheduleSave(path: string, content: string, shell: Shell): void {
  if (content === lastSavedContent) return;
  isDirty = true;
  setSaveStatus(shell.saveStatusEl, "saving", "Saving…");

  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    try {
      await api.saveFile(path, content);
      lastSavedContent = content;
      isDirty = false;
      setSaveStatus(shell.saveStatusEl, "saved", "Saved");
      // Preview refresh is handled by WS "preview-refresh" message
    } catch (err) {
      setSaveStatus(shell.saveStatusEl, "error", `Error: ${(err as Error).message}`);
    }
  }, 600);
}

// === Main ===
async function main(): Promise<void> {
  initTheme();

  const params = new URLSearchParams(location.search);
  const filePath = params.get("file");

  const shell = buildShell();

  // Show loading state
  shell.editorInner.append(el("div", { class: "loading" }, ["Loading…"]));

  // Fetch config
  try {
    config = await api.getConfig();
  } catch (err) {
    showError("Failed to load config", (err as Error).message);
    return;
  }

  // Determine file to open
  let fileToOpen: string | null = filePath;
  if (!fileToOpen) {
    try {
      const { files } = await api.listFiles();
      if (files.length > 0) {
        fileToOpen = files[0]!.path;
      }
    } catch {}
  }

  if (!fileToOpen) {
    showError("No file to edit", "No markdown files found. Use `md-editor new <path>` to create one.");
    return;
  }

  // Fetch file content
  let file: FileContent;
  try {
    file = await api.readFile(fileToOpen);
  } catch (err) {
    showError("Failed to open file", (err as Error).message);
    return;
  }

  currentFile = file;
  lastSavedContent = file.content;
  updateFilename(shell.filenameEl, file.path);
  updateStats(shell.wordCountEl, shell.readingTimeEl, file.content);

  // Load preview URL
  loadPreviewUrl(shell, file.path);

  // Remove loading indicator
  shell.editorInner.querySelector(".loading")?.remove();

  // Create editor
  const state = createEditorState(file.content, (doc) => {
    updateStats(shell.wordCountEl, shell.readingTimeEl, doc);
    scheduleSave(file.path, doc, shell);
  });
  view = createEditorView(shell.editorInner, state);
  view.focus();

  // WebSocket
  ws = new WSClient();
  ws.connect();
  ws.send({ type: "watch", path: file.path });

  ws.on((msg) => {
    if (msg.type === "file-changed" && msg.path === file.path) {
      if (!isDirty && view) {
        const selection = view.state.selection;
        const newState = createEditorState(msg.content, (doc) => {
          updateStats(shell.wordCountEl, shell.readingTimeEl, doc);
          scheduleSave(file.path, doc, shell);
        });
        view.setState(newState);
        try { view.dispatch({ selection }); } catch {}
        lastSavedContent = msg.content;
        updateStats(shell.wordCountEl, shell.readingTimeEl, msg.content);
      } else if (isDirty) {
        setSaveStatus(shell.saveStatusEl, "error", "File changed on disk — save to overwrite or reload");
      }
    } else if (msg.type === "preview-refresh" && msg.path === file.path) {
      // After a save, the dev server HMR should update. For manual refresh,
      // we reload the iframe. The HMR from astro dev typically handles this
      // automatically, so we only force-reload for the static provider.
      if (previewUrl?.startsWith("__STATIC__") && (viewMode === "split" || viewMode === "preview")) {
        refreshPreview(shell);
      }
    }
  });
}

function showError(title: string, detail: string): void {
  const app = document.getElementById("app")!;
  app.replaceChildren(
    el("div", { class: "error-screen" }, [
      el("div", { class: "error-title" }, [title]),
      el("div", { class: "error-detail" }, [detail]),
    ]),
  );
}

main().catch((err) => showError("Fatal error", (err as Error).message));
