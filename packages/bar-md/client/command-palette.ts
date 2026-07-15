import { el } from "./dom.js";

export interface Command {
  id: string;
  label: string;
  shortcut?: string;
  action: () => void;
}

/**
 * A Cmd+K / Ctrl+K command palette with fuzzy-matched actions.
 */
export class CommandPalette {
  private overlay: HTMLElement | null = null;
  private commands: Command[] = [];
  private filtered: Command[] = [];
  private selectedIdx = 0;
  private input: HTMLInputElement | null = null;
  private listEl: HTMLElement | null = null;

  constructor(commands: Command[]) {
    this.commands = commands;
    this.filtered = commands;

    document.addEventListener("keydown", (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        this.open();
      }
    });
  }

  open(): void {
    if (this.overlay) return;

    this.overlay = el("div", { class: "insert-overlay cmd-palette-overlay" });
    const dialog = el("div", { class: "cmd-palette" }, []);

    this.input = el("input", {
      class: "cmd-palette-input",
      type: "text",
      placeholder: "Type a command…",
      autofocus: "true",
    }) as HTMLInputElement;

    this.listEl = el("div", { class: "cmd-palette-list" });

    this.input.addEventListener("input", () => {
      this.filter(this.input!.value);
    });
    this.input.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") { e.preventDefault(); this.moveSelection(1); }
      if (e.key === "ArrowUp") { e.preventDefault(); this.moveSelection(-1); }
      if (e.key === "Enter") { e.preventDefault(); this.executeSelected(); }
      if (e.key === "Escape") { e.preventDefault(); this.close(); }
    });

    this.overlay.addEventListener("click", (e) => {
      if (e.target === this.overlay) this.close();
    });

    dialog.append(this.input, this.listEl);
    this.overlay.append(dialog);
    document.body.append(this.overlay);
    this.filter("");
    this.input.focus();
  }

  close(): void {
    this.overlay?.remove();
    this.overlay = null;
    this.input = null;
    this.listEl = null;
    this.selectedIdx = 0;
  }

  private filter(query: string): void {
    const q = query.toLowerCase().trim();
    if (!q) {
      this.filtered = this.commands;
    } else {
      this.filtered = this.commands.filter((cmd) => {
        return cmd.label.toLowerCase().includes(q) || cmd.id.includes(q);
      });
    }
    this.selectedIdx = 0;
    this.renderList();
  }

  private renderList(): void {
    if (!this.listEl) return;
    this.listEl.innerHTML = "";

    if (this.filtered.length === 0) {
      this.listEl.append(el("div", { class: "cmd-palette-empty" }, ["No matching commands"]));
      return;
    }

    this.filtered.forEach((cmd, i) => {
      const item = el("div", {
        class: `cmd-palette-item ${i === this.selectedIdx ? "selected" : ""}`,
      }, [
        el("span", { class: "cmd-palette-item-label" }, [cmd.label]),
        cmd.shortcut ? el("span", { class: "cmd-palette-item-shortcut" }, [cmd.shortcut]) : null,
      ].filter(Boolean) as HTMLElement[]);

      item.addEventListener("click", () => {
        this.selectedIdx = i;
        this.executeSelected();
      });
      item.addEventListener("mousemove", () => {
        this.selectedIdx = i;
        this.renderList();
      });

      this.listEl!.append(item);
    });
  }

  private moveSelection(delta: number): void {
    this.selectedIdx = Math.max(0, Math.min(this.filtered.length - 1, this.selectedIdx + delta));
    this.renderList();
    // Scroll selected into view
    const items = this.listEl?.querySelectorAll(".cmd-palette-item");
    items?.[this.selectedIdx]?.scrollIntoView({ block: "nearest" });
  }

  private executeSelected(): void {
    const cmd = this.filtered[this.selectedIdx];
    if (cmd) {
      this.close();
      cmd.action();
    }
  }
}
