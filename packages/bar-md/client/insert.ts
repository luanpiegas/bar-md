import { EditorView } from "@codemirror/view";
import { el } from "./dom.js";
import { api } from "./api.js";

export type InsertHandler = (text: string, cursorOffset?: number) => void;

/** Insert an image markdown at the cursor, uploading first. */
export async function insertImage(
  file: File,
  view: EditorView,
  onUploaded?: (url: string, alt: string) => void,
): Promise<void> {
  // Prompt for alt text before upload
  const alt = await promptAltText(file.name);
  if (alt === null) return; // cancelled

  // Upload
  const result = await api.uploadImage(file);
  const markdown = `![${alt}](${result.url})`;
  insertAtCursor(view, markdown);
  onUploaded?.(result.url, alt);
}

/** Show a dialog to get alt text for an image. Returns null if cancelled. */
function promptAltText(filename: string): Promise<string | null> {
  return new Promise((resolve) => {
    const overlay = el("div", { class: "insert-overlay" });
    const dialog = el("div", { class: "insert-dialog" }, [
      el("div", { class: "insert-dialog-title" }, ["Image alt text"]),
      el("div", { class: "insert-dialog-hint" }, [`Describe "${filename}" for accessibility and SEO.`]),
    ]);

    const input = el("input", {
      class: "insert-dialog-input",
      type: "text",
      placeholder: "e.g. Screenshot of the editor in dark mode",
      value: "",
      autofocus: "true",
    }) as HTMLInputElement;

    const btnRow = el("div", { class: "insert-dialog-actions" }, []);
    const cancelBtn = el("button", { class: "insert-dialog-btn cancel", type: "button" }, ["Cancel"]);
    const okBtn = el("button", { class: "insert-dialog-btn ok", type: "button" }, ["Insert"]);

    const close = (result: string | null) => {
      overlay.remove();
      resolve(result);
    };

    cancelBtn.addEventListener("click", () => close(null));
    okBtn.addEventListener("click", () => close(input.value.trim()));
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); close(input.value.trim()); }
      if (e.key === "Escape") { e.preventDefault(); close(null); }
    });
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) close(null);
    });

    btnRow.append(cancelBtn, okBtn);
    dialog.append(input, btnRow);
    overlay.append(dialog);
    document.body.append(overlay);
    input.focus();
  });
}

/** Insert a code block at the cursor with a language picker. */
export function insertCodeBlock(view: EditorView): void {
  const languages = [
    "text", "ts", "js", "jsx", "tsx", "python", "rust", "go", "java",
    "css", "html", "json", "yaml", "bash", "sh", "sql", "md", "diff",
  ];

  const overlay = el("div", { class: "insert-overlay" });
  const dialog = el("div", { class: "insert-dialog" }, [
    el("div", { class: "insert-dialog-title" }, ["Code block"]),
    el("div", { class: "insert-dialog-hint" }, ["Select a language:"]),
  ]);

  const selectWrap = el("div", { class: "insert-dialog-select-wrap" });
  const select = el("select", { class: "insert-dialog-select" }) as HTMLSelectElement;
  for (const lang of languages) {
    select.append(el("option", { value: lang }, [lang]));
  }
  selectWrap.append(select);

  const btnRow = el("div", { class: "insert-dialog-actions" }, []);
  const cancelBtn = el("button", { class: "insert-dialog-btn cancel", type: "button" }, ["Cancel"]);
  const okBtn = el("button", { class: "insert-dialog-btn ok", type: "button" }, ["Insert"]);

  const close = () => overlay.remove();

  cancelBtn.addEventListener("click", close);
  okBtn.addEventListener("click", () => {
    const lang = select.value;
    const sel = view.state.selection.main;
    const line = view.state.doc.lineAt(sel.from);
    const atLineStart = sel.from === line.from;
    const code = `${atLineStart ? "" : "\n"}\`\`\`${lang}\n// code here\n\`\`\`\n`;
    insertAtCursor(view, code, -2);
    close();
  });
  select.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); okBtn.click(); }
    if (e.key === "Escape") { e.preventDefault(); close(); }
  });
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) close();
  });

  btnRow.append(cancelBtn, okBtn);
  dialog.append(selectWrap, btnRow);
  overlay.append(dialog);
  document.body.append(overlay);
  select.focus();
}

/** Insert an embed (YouTube/Spotify/Twitter) at the cursor. */
export function insertEmbed(view: EditorView, ssg: string): void {
  const overlay = el("div", { class: "insert-overlay" });
  const dialog = el("div", { class: "insert-dialog" }, [
    el("div", { class: "insert-dialog-title" }, ["Insert embed"]),
    el("div", { class: "insert-dialog-hint" }, ["Paste a YouTube, Spotify, or Twitter/X URL:"]),
  ]);

  const input = el("input", {
    class: "insert-dialog-input",
    type: "text",
    placeholder: "https://youtube.com/watch?v=... or https://open.spotify.com/track/...",
    autofocus: "true",
  }) as HTMLInputElement;

  const previewEl = el("div", { class: "embed-preview" });
  const detectedEl = el("div", { class: "embed-detected" }, []);

  const detectEmbed = (url: string): EmbedInfo | null => {
    // YouTube
    const ytMatch = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube-nocookie\.com\/embed\/)([\w-]{11})/);
    if (ytMatch) {
      return { type: "youtube", id: ytMatch[1]!, title: url };
    }
    // Spotify
    const spMatch = url.match(/open\.spotify\.com\/(track|album|episode|show|playlist)\/([\w]+)/);
    if (spMatch) {
      return { type: "spotify", id: `${spMatch[1]}/${spMatch[2]}`, title: url };
    }
    // Twitter/X
    const twMatch = url.match(/(?:twitter\.com|x\.com)\/\w+\/status\/(\d+)/);
    if (twMatch) {
      return { type: "twitter", id: twMatch[1]!, title: url };
    }
    return null;
  };

  input.addEventListener("input", () => {
    const info = detectEmbed(input.value.trim());
    if (info) {
      detectedEl.textContent = `Detected: ${info.type}`;
      detectedEl.className = "embed-detected ok";
    } else if (input.value.trim()) {
      detectedEl.textContent = "Unknown embed type";
      detectedEl.className = "embed-detected err";
    } else {
      detectedEl.textContent = "";
    }
  });

  const btnRow = el("div", { class: "insert-dialog-actions" }, []);
  const cancelBtn = el("button", { class: "insert-dialog-btn cancel", type: "button" }, ["Cancel"]);
  const okBtn = el("button", { class: "insert-dialog-btn ok", type: "button" }, ["Insert"]);

  const close = () => overlay.remove();

  const doInsert = () => {
    const info = detectEmbed(input.value.trim());
    if (!info) return;
    const snippet = formatEmbed(info, ssg);
    insertAtCursor(view, snippet);
    close();
  };

  cancelBtn.addEventListener("click", close);
  okBtn.addEventListener("click", doInsert);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); doInsert(); }
    if (e.key === "Escape") { e.preventDefault(); close(); }
  });
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) close();
  });

  btnRow.append(cancelBtn, okBtn);
  dialog.append(input, detectedEl, btnRow);
  overlay.append(dialog);
  document.body.append(overlay);
  input.focus();
}

interface EmbedInfo {
  type: "youtube" | "spotify" | "twitter";
  id: string;
  title: string;
}

function formatEmbed(info: EmbedInfo, ssg: string): string {
  if (ssg === "astro") {
    // MDX component syntax for Astro
    switch (info.type) {
      case "youtube":
        return `<YouTube id="${info.id}" title="${info.title}" />\n`;
      case "spotify":
        return `<Spotify id="${info.id}" />\n`;
      case "twitter":
        return `<Tweet id="${info.id}" />\n`;
    }
  }

  if (ssg === "hugo") {
    // Hugo shortcodes
    switch (info.type) {
      case "youtube":
        return `{{< youtube ${info.id} >}}\n`;
      case "spotify":
        return `{{< spotify type="${info.id.split("/")[0]}" id="${info.id.split("/")[1]}" >}}\n`;
      case "twitter":
        return `{{< tweet user="user" id="${info.id}" >}}\n`;
    }
  }

  // Default: raw HTML iframe
  switch (info.type) {
    case "youtube":
      return `<iframe width="100%" height="315" src="https://www.youtube-nocookie.com/embed/${info.id}" frameborder="0" allowfullscreen loading="lazy"></iframe>\n`;
    case "spotify":
      return `<iframe src="https://open.spotify.com/embed/${info.id}" width="100%" height="152" frameborder="0" allowfullscreen loading="lazy"></iframe>\n`;
    case "twitter":
      return `<blockquote class="twitter-tweet"><a href="https://twitter.com/i/web/status/${info.id}">View tweet</a></blockquote>\n`;
  }
}

/** Insert text at the cursor position in the editor. */
function insertAtCursor(view: EditorView, text: string, cursorOffset = 0): void {
  const sel = view.state.selection.main;
  const transaction = view.state.update({
    changes: { from: sel.from, to: sel.to, insert: text },
    selection: { anchor: sel.from + text.length + cursorOffset },
  });
  view.dispatch(transaction);
  view.focus();
}

/** Set up drag-drop and paste image handling on the editor. */
export function setupImageHandlers(
  view: EditorView,
  onProgress?: (msg: string) => void,
): () => void {
  const dom = view.dom;

  const handleDrop = async (e: DragEvent) => {
    if (!e.dataTransfer?.files?.length) return;
    const files = Array.from(e.dataTransfer.files).filter((f) => f.type.startsWith("image/"));
    if (files.length === 0) return;

    e.preventDefault();
    for (const file of files) {
      try {
        onProgress?.(`Uploading ${file.name}…`);
        await insertImage(file, view);
        onProgress?.("");
      } catch (err) {
        onProgress?.(`Upload failed: ${(err as Error).message}`);
      }
    }
  };

  const handlePaste = async (e: ClipboardEvent) => {
    if (!e.clipboardData?.files?.length) return;
    const files = Array.from(e.clipboardData.files).filter((f) => f.type.startsWith("image/"));
    if (files.length === 0) return;

    e.preventDefault();
    for (const file of files) {
      try {
        onProgress?.(`Uploading pasted image…`);
        await insertImage(file, view);
        onProgress?.("");
      } catch (err) {
        onProgress?.(`Upload failed: ${(err as Error).message}`);
      }
    }
  };

  dom.addEventListener("drop", handleDrop);
  dom.addEventListener("dragover", (e) => {
    if (e.dataTransfer?.types?.includes("Files")) e.preventDefault();
  });
  dom.addEventListener("paste", handlePaste);

  return () => {
    dom.removeEventListener("drop", handleDrop);
    dom.removeEventListener("paste", handlePaste);
  };
}
