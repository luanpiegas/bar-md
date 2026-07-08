import { EditorView } from "@codemirror/view";
import { createEditorState, createEditorView } from "./editor.js";
import { api } from "./api.js";
import { WSClient } from "./ws.js";
import { splitFrontmatter, countWords, readingTime } from "./utils.js";
import type { ServerConfig, FileContent } from "../src/server/types.js";

// === State ===
let view: EditorView | null = null;
let config: ServerConfig | null = null;
let currentFile: FileContent | null = null;
let ws: WSClient | null = null;
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let isDirty = false;
let lastSavedContent = "";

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

// === Icons (minimal SVG) ===
function iconSun(): string {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>`;
}

function iconMoon(): string {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`;
}

function iconSave(): string {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>`;
}

// === UI ===
function buildShell(): {
  toolbar: HTMLElement;
  editorPane: HTMLElement;
  statusbar: HTMLElement;
  filenameEl: HTMLElement;
  saveStatusEl: HTMLElement;
  saveTextEl: HTMLElement;
  wordCountEl: HTMLElement;
  readingTimeEl: HTMLElement;
} {
  const app = document.getElementById("app")!;

  // Toolbar
  const filenameEl = el("div", { class: "toolbar-file" });
  const themeBtn = el("button", {
    class: "theme-toggle",
    "aria-label": "Toggle theme",
    type: "button",
  });
  themeBtn.addEventListener("click", toggleTheme);

  const toolbar = el("div", { class: "toolbar" }, [
    filenameEl,
    el("div", { class: "toolbar-actions" }, [themeBtn]),
  ]);

  // Editor pane
  const editorInner = el("div", { class: "editor-pane-inner" });
  const editorPane = el("div", { class: "editor-pane" }, [editorInner]);

  // Status bar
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

  app.replaceChildren(toolbar, editorPane, statusbar);

  return {
    toolbar,
    editorPane,
    statusbar,
    filenameEl,
    saveStatusEl,
    saveTextEl,
    wordCountEl,
    readingTimeEl,
  };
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

// === Autosave ===
function scheduleSave(path: string, content: string, saveStatusEl: HTMLElement): void {
  if (content === lastSavedContent) return;
  isDirty = true;
  setSaveStatus(saveStatusEl, "saving", "Saving…");

  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    try {
      const result = await api.saveFile(path, content);
      lastSavedContent = content;
      isDirty = false;
      setSaveStatus(saveStatusEl, "saved", "Saved");
      if (currentFile) {
        currentFile.mtime = result.mtime;
      }
    } catch (err) {
      setSaveStatus(saveStatusEl, "error", `Error: ${(err as Error).message}`);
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
  shell.editorPane.querySelector(".editor-pane-inner")!.append(
    el("div", { class: "loading" }, ["Loading…"]),
  );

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
    // List files and pick the most recent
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

  // Remove loading indicator
  const loadingEl = shell.editorPane.querySelector(".loading");
  loadingEl?.remove();

  // Create editor
  const editorParent = shell.editorPane.querySelector(".editor-pane-inner")!;
  const state = createEditorState(file.content, (doc) => {
    updateStats(shell.wordCountEl, shell.readingTimeEl, doc);
    scheduleSave(file.path, doc, shell.saveStatusEl);
  });
  view = createEditorView(editorParent as HTMLElement, state);
  view.focus();

  // WebSocket
  ws = new WSClient();
  ws.connect();
  ws.send({ type: "watch", path: file.path });

  ws.on((msg) => {
    if (msg.type === "file-changed" && msg.path === file.path) {
      // External change — reload if no unsaved edits
      if (!isDirty && view) {
        const selection = view.state.selection;
        const newState = createEditorState(msg.content, (doc) => {
          updateStats(shell.wordCountEl, shell.readingTimeEl, doc);
          scheduleSave(file.path, doc, shell.saveStatusEl);
        });
        view.setState(newState);
        try {
          view.dispatch({ selection });
        } catch {}
        lastSavedContent = msg.content;
        updateStats(shell.wordCountEl, shell.readingTimeEl, msg.content);
      } else if (isDirty) {
        setSaveStatus(shell.saveStatusEl, "error", "File changed on disk — save to overwrite or reload");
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
