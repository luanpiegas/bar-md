import { load as yamlLoad, dump as yamlDump } from "js-yaml";
import { el } from "./dom.js";
import {
  type FrontmatterData,
  formatDateInput,
  formatDateTimeInput,
  formatDateYaml,
} from "./frontmatter.js";
import type { ServerConfig } from "../src/server/types.js";

export type FrontmatterChangeHandler = (data: FrontmatterData) => void;

interface FieldDef {
  name: string;
  label?: string;
  type?: string;
  required?: boolean;
  default?: unknown;
  options?: string[];
  help?: string;
  role?: string;
}

export class FrontmatterForm {
  private panel: HTMLElement;
  private formEl: HTMLElement;
  private rawEl: HTMLTextAreaElement;
  private isRaw = false;
  private data: FrontmatterData;
  private fields: FieldDef[];
  private onChange: FrontmatterChangeHandler;
  private overlay: HTMLElement | null = null;

  constructor(
    fields: ServerConfig["frontmatter"],
    initialData: FrontmatterData,
    onChange: FrontmatterChangeHandler,
  ) {
    this.fields = fields as FieldDef[];
    this.data = { ...initialData };
    this.onChange = onChange;
    this.formEl = el("div", { class: "frontmatter-form" });
    this.rawEl = el("textarea", {
      class: "frontmatter-raw",
      spellcheck: "false",
    }) as HTMLTextAreaElement;

    this.panel = this.buildPanel();
    this.renderForm();
    this.renderRaw();

    this.panel.querySelector(".frontmatter-body")!.append(this.formEl);

    this.rawEl.addEventListener("input", () => {
      try {
        this.data = (yamlLoad(this.rawEl.value) as FrontmatterData) ?? {};
        this.onChange(this.data);
      } catch {
      }
    });
  }

  private buildPanel(): HTMLElement {
    const modeBtn = el("button", {
      class: "frontmatter-mode-btn",
      type: "button",
      title: "Toggle raw YAML",
    }, ["Form"]);

    const body = el("div", { class: "frontmatter-body" });

    const panel = el("div", { class: "frontmatter-panel" }, [body]);

    modeBtn.addEventListener("click", () => {
      this.isRaw = !this.isRaw;
      modeBtn.textContent = this.isRaw ? "Raw" : "Form";
      const bodyEl = this.panel.querySelector(".frontmatter-body")!;
      if (this.isRaw) {
        this.renderRaw();
        this.formEl.remove();
        bodyEl.append(this.rawEl);
      } else {
        try {
          this.data = (yamlLoad(this.rawEl.value) as FrontmatterData) ?? {};
        } catch {}
        this.rawEl.remove();
        this.renderForm();
        bodyEl.append(this.formEl);
      }
    });

    panel.prepend(modeBtn);

    return panel;
  }

  private renderForm(): void {
    this.formEl.innerHTML = "";
    for (const field of this.fields) {
      const value = this.data[field.name];
      this.formEl.append(this.buildField(field, value));
    }
  }

  private buildField(field: FieldDef, value: unknown): HTMLElement {
    const label = field.label ?? field.name;
    const labelEl = el("label", { class: "fm-label" }, [label]);
    if (field.required) {
      labelEl.append(el("span", { class: "fm-required" }, ["*"]));
    }

    let input: HTMLElement;
    const type = field.type ?? "string";

    switch (type) {
      case "text":
        input = this.buildTextField(field, value);
        break;
      case "date":
        input = this.buildDateField(field, value, "date");
        break;
      case "datetime":
        input = this.buildDateField(field, value, "datetime-local");
        break;
      case "boolean":
        input = this.buildBooleanField(field, value);
        break;
      case "tags":
        input = this.buildTagsField(field, value);
        break;
      case "select":
        input = this.buildSelectField(field, value);
        break;
      case "image":
        input = this.buildImageField(field, value);
        break;
      default:
        input = this.buildStringField(field, value);
    }

    const fieldWrap = el("div", { class: "fm-field", "data-field": field.name }, [
      labelEl,
      input,
    ]);

    if (field.help) {
      fieldWrap.append(el("div", { class: "fm-help" }, [field.help]));
    }

    return fieldWrap;
  }

  private buildStringField(field: FieldDef, value: unknown): HTMLElement {
    const input = el("input", {
      class: "fm-input",
      type: "text",
      value: String(value ?? ""),
      placeholder: field.name,
    });
    input.addEventListener("input", () => {
      this.data[field.name] = (input as HTMLInputElement).value;
      this.onChange(this.data);
    });
    return input;
  }

  private buildTextField(field: FieldDef, value: unknown): HTMLElement {
    const textarea = el("textarea", {
      class: "fm-textarea",
      rows: "2",
      placeholder: field.name,
    });
    (textarea as HTMLTextAreaElement).value = String(value ?? "");
    textarea.addEventListener("input", () => {
      this.data[field.name] = (textarea as HTMLTextAreaElement).value;
      this.onChange(this.data);
    });
    return textarea;
  }

  private buildDateField(field: FieldDef, value: unknown, inputType: string): HTMLElement {
    const input = el("input", {
      class: "fm-input",
      type: inputType,
    });
    const formatted = inputType === "date"
      ? formatDateInput(value)
      : formatDateTimeInput(value);
    (input as HTMLInputElement).value = formatted;
    input.addEventListener("input", () => {
      const v = (input as HTMLInputElement).value;
      this.data[field.name] = v ? formatDateYaml(v, inputType === "date" ? "date" : "datetime") : "";
      this.onChange(this.data);
    });
    return input;
  }

  private buildBooleanField(field: FieldDef, value: unknown): HTMLElement {
    const checkbox = el("input", {
      class: "fm-checkbox",
      type: "checkbox",
    }) as HTMLInputElement;
    checkbox.checked = Boolean(value);
    checkbox.addEventListener("change", () => {
      this.data[field.name] = checkbox.checked;
      this.onChange(this.data);
    });
    return checkbox;
  }

  private buildTagsField(field: FieldDef, value: unknown): HTMLElement {
    const tags = Array.isArray(value) ? value.map(String) : [];
    const wrap = el("div", { class: "fm-tags-wrap" });
    const tagsList = el("div", { class: "fm-tags-list" });
    const input = el("input", {
      class: "fm-tags-input",
      type: "text",
      placeholder: "Add tag + Enter",
    });

    const renderTags = () => {
      tagsList.innerHTML = "";
      for (const tag of tags) {
        const tagEl = el("span", { class: "fm-tag" }, [tag]);
        const removeBtn = el("button", {
          class: "fm-tag-remove",
          type: "button",
        }, ["\u00d7"]);
        removeBtn.addEventListener("click", () => {
          const idx = tags.indexOf(tag);
          if (idx >= 0) tags.splice(idx, 1);
          this.data[field.name] = [...tags];
          this.onChange(this.data);
          renderTags();
        });
        tagEl.append(removeBtn);
        tagsList.append(tagEl);
      }
    };

    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === ",") {
        e.preventDefault();
        const v = (input as HTMLInputElement).value.trim();
        if (v && !tags.includes(v)) {
          tags.push(v);
          this.data[field.name] = [...tags];
          this.onChange(this.data);
          (input as HTMLInputElement).value = "";
          renderTags();
        }
      }
    });

    renderTags();
    wrap.append(tagsList, input);
    return wrap;
  }

  private buildSelectField(field: FieldDef, value: unknown): HTMLElement {
    const select = el("select", { class: "fm-select" });
    select.append(el("option", { value: "" }, ["\u2014 Select \u2014"]));
    for (const opt of field.options ?? []) {
      const option = el("option", { value: opt }, [opt]);
      if (opt === String(value ?? "")) {
        (option as HTMLOptionElement).selected = true;
      }
      select.append(option);
    }
    select.addEventListener("change", () => {
      this.data[field.name] = (select as HTMLSelectElement).value;
      this.onChange(this.data);
    });
    return select;
  }

  private buildImageField(field: FieldDef, value: unknown): HTMLElement {
    const input = el("input", {
      class: "fm-input",
      type: "text",
      value: String(value ?? ""),
      placeholder: "/images/cover.jpg",
    });
    input.addEventListener("input", () => {
      this.data[field.name] = (input as HTMLInputElement).value;
      this.onChange(this.data);
    });
    return input;
  }

  private renderRaw(): void {
    this.rawEl.value = Object.keys(this.data).length > 0
      ? yamlDump(this.data, { indent: 2, lineWidth: 120, noRefs: true })
      : "";
  }

  updateData(data: FrontmatterData): void {
    this.data = { ...data };
    if (!this.isRaw) {
      this.renderForm();
    } else {
      this.renderRaw();
    }
  }

  getData(): FrontmatterData {
    return this.data;
  }

  open(): void {
    if (this.overlay) return;
    const overlay = el("div", { class: "dialog-overlay" });
    const close = () => this.close();
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) close();
    });
    document.addEventListener("keydown", this._onKeydown);

    const dialog = el("div", { class: "dialog dialog--wide" }, [
      el("div", { class: "dialog-header" }, [
        el("span", { class: "dialog-title" }, ["Frontmatter"]),
        el("button", { class: "dialog-close", type: "button", html: "\u2715" }),
      ]),
      this.panel,
    ]);
    dialog.querySelector(".dialog-close")!.addEventListener("click", close);

    overlay.append(dialog);
    document.body.append(overlay);
    this.overlay = overlay;
  }

  close(): void {
    if (!this.overlay) return;
    document.removeEventListener("keydown", this._onKeydown);
    this.overlay.remove();
    this.overlay = null;
  }

  private _onKeydown = (e: KeyboardEvent): void => {
    if (e.key === "Escape") this.close();
  };
}
