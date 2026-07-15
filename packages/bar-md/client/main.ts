import { EditorView } from "@codemirror/view";
import { createEditorState, createEditorView } from "./editor.js";
import { api } from "./api.js";
import { WSClient } from "./ws.js";
import { countWords, readingTime } from "./utils.js";
import { el } from "./dom.js";
import { parseFrontmatter, serializeFrontmatter, type FrontmatterData } from "./frontmatter.js";
import { FrontmatterForm } from "./frontmatter-form.js";
import { insertImage, insertCodeBlock, insertEmbed, setupImageHandlers } from "./insert.js";
import { SeoPanel } from "./seo-panel.js";
import { CommandPalette, type Command } from "./command-palette.js";
import type { ServerConfig, FileContent } from "../src/server/types.js";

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
let fmForm: FrontmatterForm | null = null;
let seoPanel: SeoPanel | null = null;
let fmData: FrontmatterData = {};
let bodyContent = "";

interface Shell {
  toolbar: HTMLElement;
  editorPane: HTMLElement;
  editorInner: HTMLElement;
  editorScroll: HTMLElement;
  previewPane: HTMLElement;
  previewFrame: HTMLIFrameElement;
  previewToolbar: HTMLElement;
  statusbar: HTMLElement;
  filenameEl: HTMLElement;
  saveStatusEl: HTMLElement;
  saveTextEl: HTMLElement;
  wordCountEl: HTMLElement;
  readingTimeEl: HTMLElement;
  uploadProgressEl: HTMLElement;
  viewModeBtns: Record<ViewMode, HTMLButtonElement>;
  btnFrontmatter: HTMLButtonElement;
  btnSeo: HTMLButtonElement;
}

type ViewMode = "editor" | "split" | "preview";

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

const ICONS = {
  editor: `<svg  xmlns="http://www.w3.org/2000/svg" width="24" height="24"  
fill="currentColor" viewBox="0 0 24 24" >
<!--Boxicons v3.0.8 https://boxicons.com | License  https://docs.boxicons.com/free-->
<path d="m17.71 7.29-3-3a.996.996 0 0 0-1.41 0l-11.01 11A1 1 0 0 0 2 16v3c0 .55.45 1 1 1h3c.27 0 .52-.11.71-.29l11-11a.996.996 0 0 0 0-1.41ZM5.59 18H4v-1.59l7.5-7.5 1.59 1.59zm8.91-8.91L12.91 7.5 14 6.41 15.59 8zM11 18h11v2H11z"></path>
</svg>`,
  split: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="12" y1="3" x2="12" y2="21"/></svg>`,
  preview: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`,
  external: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>`,
  refresh: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>`,
  image: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>`,
  code: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>`,
  embed: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>`,
  frontmatter: `<svg  xmlns="http://www.w3.org/2000/svg" width="24" height="24"  
fill="currentColor" viewBox="0 0 24 24" >
<!--Boxicons v3.0.8 https://boxicons.com | License  https://docs.boxicons.com/free-->
<path d="M11 11h2v6h-2zm0-4h2v2h-2z"></path><path d="M12 22c5.51 0 10-4.49 10-10S17.51 2 12 2 2 6.49 2 12s4.49 10 10 10m0-18c4.41 0 8 3.59 8 8s-3.59 8-8 8-8-3.59-8-8 3.59-8 8-8"></path>
</svg>`,
  seo: `<svg  xmlns="http://www.w3.org/2000/svg" width="24" height="24"  
fill="currentColor" viewBox="0 0 24 24" >
<!--Boxicons v3.0.8 https://boxicons.com | License  https://docs.boxicons.com/free-->
<path d="m17.06 14.94-2.8-1.34A6.96 6.96 0 0 0 16 9c0-3.86-3.14-7-7-7S2 5.14 2 9s3.14 7 7 7c1.76 0 3.37-.66 4.6-1.74l1.34 2.8 5 5 2.12-2.12zM9 14c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5"></path>
</svg>`,
};

function buildShell(): Shell {
  const app = document.getElementById("app")!;

  const filenameEl = el("div", { class: "toolbar-file" });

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

  const themeBtn = el("button", {
    class: "theme-toggle",
    "aria-label": "Toggle theme",
    type: "button",
  });
  themeBtn.addEventListener("click", toggleTheme);

  const btnImage = el("button", {
    class: "toolbar-btn insert-btn",
    title: "Insert image",
    type: "button",
    html: ICONS.image,
  });
  const btnCode = el("button", {
    class: "toolbar-btn insert-btn",
    title: "Insert code block",
    type: "button",
    html: ICONS.code,
  });
  const btnEmbed = el("button", {
    class: "toolbar-btn insert-btn",
    title: "Insert embed (YouTube/Spotify/Twitter)",
    type: "button",
    html: ICONS.embed,
  });

  const btnFrontmatter = el("button", {
    class: "toolbar-btn",
    title: "Frontmatter",
    type: "button",
    html: ICONS.frontmatter,
  }) as HTMLButtonElement;

  const btnSeo = el("button", {
    class: "toolbar-btn",
    title: "SEO",
    type: "button",
    html: ICONS.seo,
  }) as HTMLButtonElement;

  const toolbar = el("div", { class: "toolbar" }, [
    filenameEl,
    el("div", { class: "toolbar-actions" }, [
      el("div", { class: "insert-group" }, [btnImage, btnCode, btnEmbed]),
      el("div", { class: "toolbar-separator" }),
      el("div", { class: "meta-group" }, [btnFrontmatter, btnSeo]),
      el("div", { class: "toolbar-separator" }),
      el("div", { class: "view-mode-group" }, [btnEditor, btnSplit, btnPreview]),
      themeBtn,
    ]),
  ]);

  const editorInner = el("div", { class: "editor-pane-inner" });
  const editorScroll = el("div", { class: "editor-scroll" }, [editorInner]);
  const editorPane = el("div", { class: "editor-pane" }, [editorScroll]);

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

  const contentArea = el("div", { class: "content-area" }, [editorPane, previewPane]);

  const saveDot = el("span", { class: "save-dot" });
  const saveTextEl = el("span", {});
  const saveStatusEl = el("div", { class: "statusbar-save saved" }, [saveDot, saveTextEl]);
  saveStatusEl.dataset.status = "saved";

  const wordCountEl = el("span", { class: "statusbar-item" }, ["0 words"]);
  const readingTimeEl = el("span", { class: "statusbar-item" }, ["1 min read"]);
  const uploadProgressEl = el("span", { class: "statusbar-item upload-progress" }, []);

  const statusbar = el("div", { class: "statusbar" }, [
    saveStatusEl,
    uploadProgressEl,
    el("span", { class: "statusbar-spacer" }),
    wordCountEl,
    readingTimeEl,
  ]);

  app.replaceChildren(toolbar, contentArea, statusbar);

  const shell: Shell = {
    toolbar,
    editorPane,
    editorInner,
    editorScroll,
    previewPane,
    previewFrame,
    previewToolbar,
    statusbar,
    filenameEl,
    saveStatusEl,
    saveTextEl,
    wordCountEl,
    readingTimeEl,
    uploadProgressEl,
    viewModeBtns,
    btnFrontmatter,
    btnSeo,
  };

  for (const [mode, btn] of Object.entries(viewModeBtns)) {
    btn.addEventListener("click", () => setViewMode(mode as ViewMode, shell));
  }
  refreshBtn.addEventListener("click", () => refreshPreview(shell));

  const savedMode = localStorage.getItem("md-editor-view-mode") as ViewMode | null;
  setViewMode(savedMode === "split" || savedMode === "preview" ? savedMode : "editor", shell);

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

  if (mode === "editor" || mode === "split") {
    setTimeout(() => view?.focus(), 50);
  }
}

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
    shell.previewFrame.src = previewUrl;
  }
}

function getToken(): string {
  const fromWindow = (window as any).__MD_EDITOR_TOKEN__ as string | undefined;
  if (fromWindow) return fromWindow;
  const params = new URLSearchParams(location.search);
  return params.get("token") ?? "";
}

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

function getFullContent(): string {
  return serializeFrontmatter(fmData, bodyContent);
}

function updateSeo(): void {
  if (seoPanel && config) {
    seoPanel.update(fmData, bodyContent, config.frontmatter);
  }
}

function scheduleSave(path: string, shell: Shell): void {
  const fullContent = getFullContent();
  if (fullContent === lastSavedContent) return;
  isDirty = true;
  setSaveStatus(shell.saveStatusEl, "saving", "Saving…");

  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    try {
      const content = getFullContent();
      await api.saveFile(path, content);
      lastSavedContent = content;
      isDirty = false;
      setSaveStatus(shell.saveStatusEl, "saved", "Saved");
    } catch (err) {
      setSaveStatus(shell.saveStatusEl, "error", `Error: ${(err as Error).message}`);
    }
  }, 600);
}

async function main(): Promise<void> {
  initTheme();

  const params = new URLSearchParams(location.search);
  const filePath = params.get("file");

  const shell = buildShell();

  shell.editorInner.append(el("div", { class: "loading" }, ["Loading…"]));

  try {
    config = await api.getConfig();
  } catch (err) {
    showError("Failed to load config", (err as Error).message);
    return;
  }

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
    showError("No file to edit", "No markdown files found. Use `bar new <path>` to create one.");
    return;
  }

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

  const parsed = parseFrontmatter(file.content);
  fmData = parsed.frontmatter;
  bodyContent = parsed.body;

  updateStats(shell.wordCountEl, shell.readingTimeEl, bodyContent);

  loadPreviewUrl(shell, file.path);

  shell.editorInner.querySelector(".loading")?.remove();

  fmForm = new FrontmatterForm(
    config.frontmatter,
    fmData,
    (data) => {
      fmData = data;
      scheduleSave(file.path, shell);
      updateSeo();
    },
  );

  seoPanel = new SeoPanel();
  updateSeo();

  shell.btnFrontmatter.addEventListener("click", () => fmForm?.open());
  shell.btnSeo.addEventListener("click", () => seoPanel?.open());

  const state = createEditorState(bodyContent, (doc) => {
    bodyContent = doc;
    updateStats(shell.wordCountEl, shell.readingTimeEl, doc);
    scheduleSave(file.path, shell);
    updateSeo();
  });
  view = createEditorView(shell.editorInner, state);
  view.focus();

  const btnImage = shell.toolbar.querySelector("[title='Insert image']") as HTMLButtonElement;
  const btnCode = shell.toolbar.querySelector("[title='Insert code block']") as HTMLButtonElement;
  const btnEmbed = shell.toolbar.querySelector("[title='Insert embed (YouTube/Spotify/Twitter)']") as HTMLButtonElement;

  btnImage?.addEventListener("click", () => {
    const fileInput = el("input", { type: "file", accept: "image/*" }) as HTMLInputElement;
    fileInput.style.display = "none";
    document.body.append(fileInput);
    fileInput.addEventListener("change", async () => {
      const f = fileInput.files?.[0];
      if (f && view) {
        try {
          shell.uploadProgressEl.textContent = `Uploading ${f.name}…`;
          await insertImage(f, view);
          shell.uploadProgressEl.textContent = "";
        } catch (err) {
          shell.uploadProgressEl.textContent = `Upload failed: ${(err as Error).message}`;
          setTimeout(() => { shell.uploadProgressEl.textContent = ""; }, 3000);
        }
      }
      fileInput.remove();
    });
    fileInput.click();
  });

  btnCode?.addEventListener("click", () => {
    if (view) insertCodeBlock(view);
  });

  btnEmbed?.addEventListener("click", () => {
    if (view && config) insertEmbed(view, config.ssg);
  });

  if (view) {
    setupImageHandlers(view, (msg) => {
      shell.uploadProgressEl.textContent = msg;
      if (!msg) setTimeout(() => { shell.uploadProgressEl.textContent = ""; }, 2000);
    });
  }

  const commands: Command[] = [
    { id: "insert-image", label: "Insert image", action: () => btnImage?.click() },
    { id: "insert-code", label: "Insert code block", action: () => { if (view) insertCodeBlock(view); } },
    { id: "insert-embed", label: "Insert embed (YouTube/Spotify/Twitter)", action: () => { if (view && config) insertEmbed(view, config.ssg); } },
    { id: "view-editor", label: "View: editor only", action: () => setViewMode("editor", shell) },
    { id: "view-split", label: "View: split", action: () => setViewMode("split", shell) },
    { id: "view-preview", label: "View: preview only", action: () => setViewMode("preview", shell) },
    { id: "toggle-theme", label: "Toggle dark/light theme", shortcut: "⌘ ⇧ L", action: () => toggleTheme() },
    { id: "refresh-preview", label: "Refresh preview", action: () => refreshPreview(shell) },
    { id: "open-preview", label: "Open preview in browser", action: () => { if (previewUrl) window.open(previewUrl, "_blank"); } },
    { id: "open-frontmatter", label: "Open frontmatter", shortcut: "⌘ ⇧ M", action: () => fmForm?.open() },
    { id: "open-seo", label: "Open SEO", shortcut: "⌘ ⇧ I", action: () => seoPanel?.open() },
  ];
  new CommandPalette(commands);

  document.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key === "l") {
      e.preventDefault();
      toggleTheme();
    }
    if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key === "s") {
      e.preventDefault();
      setViewMode("split", shell);
    }
    if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key === "e") {
      e.preventDefault();
      setViewMode("editor", shell);
    }
    if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key === "p") {
      e.preventDefault();
      setViewMode("preview", shell);
    }
    if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key === "m") {
      e.preventDefault();
      fmForm?.open();
    }
    if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key === "i") {
      e.preventDefault();
      seoPanel?.open();
    }
  });

  ws = new WSClient();
  ws.connect();
  ws.send({ type: "watch", path: file.path });

  ws.on((msg) => {
    if (msg.type === "file-changed" && msg.path === file.path) {
      if (!isDirty && view) {
        const reparsed = parseFrontmatter(msg.content);
        fmData = reparsed.frontmatter;
        bodyContent = reparsed.body;
        fmForm?.updateData(fmData);
        updateSeo();

        const selection = view.state.selection;
        const newState = createEditorState(bodyContent, (doc) => {
          bodyContent = doc;
          updateStats(shell.wordCountEl, shell.readingTimeEl, doc);
          scheduleSave(file.path, shell);
        });
        view.setState(newState);
        try { view.dispatch({ selection }); } catch {}
        lastSavedContent = msg.content;
        updateStats(shell.wordCountEl, shell.readingTimeEl, bodyContent);
      } else if (isDirty) {
        setSaveStatus(shell.saveStatusEl, "error", "File changed on disk — save to overwrite or reload");
      }
    } else if (msg.type === "preview-refresh" && msg.path === file.path) {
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
