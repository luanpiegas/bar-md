import { EditorState } from "@codemirror/state";
import { EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter, drawSelection } from "@codemirror/view";
import { defaultKeymap, historyKeymap, history, indentWithTab } from "@codemirror/commands";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { languages } from "@codemirror/language-data";
import { syntaxHighlighting, defaultHighlightStyle, HighlightStyle, bracketMatching, foldGutter } from "@codemirror/language";
import { tags as t } from "@lezer/highlight";

/** B/W minimalist CodeMirror theme. */
const bwTheme = EditorView.theme(
  {
    "&": {
      backgroundColor: "var(--bg)",
      color: "var(--fg)",
      height: "100%",
    },
    ".cm-scroller": {
      fontFamily: "var(--font-body)",
      fontSize: "17px",
      lineHeight: "1.75",
    },
    ".cm-content": {
      caretColor: "var(--cursor)",
      padding: "0",
    },
    ".cm-line": {
      padding: "0",
    },
    ".cm-lineNumbers .cm-gutterElement": {
      color: "var(--fg-muted)",
      fontFamily: "var(--font-ui)",
      fontSize: "0.8rem",
    },
    "&.cm-focused": {
      outline: "none",
    },
    ".cm-selectionBackground, &.cm-focused .cm-selectionBackground, .cm-selectionLayer .cm-selectionBackground": {
      backgroundColor: "color-mix(in srgb, var(--selection) 18%, transparent)",
    },
    "::selection": {
      backgroundColor: "color-mix(in srgb, var(--selection) 18%, transparent)",
    },
    ".cm-cursor, .cm-dropCursor": {
      borderLeftColor: "var(--cursor)",
      borderLeftWidth: "2px",
    },
    ".cm-gutters": {
      borderRight: "1px solid var(--border)",
      backgroundColor: "transparent",
      color: "var(--fg-muted)",
    },
    ".cm-activeLine": {
      backgroundColor: "transparent",
    },
    ".cm-activeLineGutter": {
      backgroundColor: "transparent",
      color: "var(--fg)",
    },
    ".cm-foldPlaceholder": {
      backgroundColor: "var(--bg-elevated)",
      border: "1px solid var(--border)",
      color: "var(--fg-muted)",
      borderRadius: "3px",
      padding: "0 4px",
    },
  },
  { dark: false },
);

/** Syntax highlight style for markdown — B/W with weight/style variations. */
const bwHighlight = HighlightStyle.define([
  { tag: t.heading1, fontFamily: "var(--font-ui)", fontWeight: "700", fontSize: "1.6em" },
  { tag: t.heading2, fontFamily: "var(--font-ui)", fontWeight: "600", fontSize: "1.35em" },
  { tag: t.heading3, fontFamily: "var(--font-ui)", fontWeight: "600", fontSize: "1.15em" },
  { tag: [t.heading4, t.heading5, t.heading6], fontFamily: "var(--font-ui)", fontWeight: "600" },
  { tag: t.strong, fontWeight: "700" },
  { tag: t.emphasis, fontStyle: "italic" },
  { tag: t.link, textDecoration: "underline", textUnderlineOffset: "2px" },
  { tag: t.url, color: "var(--fg-muted)", fontFamily: "var(--font-mono)", fontSize: "0.9em" },
  { tag: t.quote, color: "var(--fg-muted)", fontStyle: "italic" },
  { tag: t.list, color: "var(--fg-muted)" },
  { tag: t.monospace, fontFamily: "var(--font-mono)", fontSize: "0.9em" },
  { tag: t.processingInstruction, color: "var(--fg-muted)", fontFamily: "var(--font-mono)", fontSize: "0.85em" },
  { tag: t.meta, color: "var(--fg-muted)" },
  { tag: t.contentSeparator, color: "var(--fg-muted)" },
]);

export function createEditorState(doc: string, onChange: (doc: string) => void): EditorState {
  return EditorState.create({
    doc,
    extensions: [
      history(),
      lineNumbers(),
      foldGutter(),
      drawSelection(),
      bracketMatching(),
      highlightActiveLine(),
      highlightActiveLineGutter(),
      EditorView.lineWrapping,
      keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
      markdown({
        base: markdownLanguage,
        codeLanguages: languages,
        addKeymap: true,
      }),
      syntaxHighlighting(bwHighlight),
      syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
      bwTheme,
      EditorView.updateListener.of((update) => {
        if (update.docChanged) {
          onChange(update.state.doc.toString());
        }
      }),
    ],
  });
}

export function createEditorView(parent: HTMLElement, state: EditorState): EditorView {
  return new EditorView({ state, parent });
}
