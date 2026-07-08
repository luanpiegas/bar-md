import { el } from "./dom.js";
import { type SeoResult, type SeoCheck, type CheckStatus, analyzeSeo } from "./seo.js";
import { type FrontmatterData, serializeFrontmatter } from "./frontmatter.js";

interface SeoField { name: string; role?: string }

/**
 * A collapsible SEO panel that shows a scored checklist.
 * Updates live as the content changes.
 */
export class SeoPanel {
  private panel: HTMLElement;
  private scoreEl: HTMLElement;
  private scoreBarEl: HTMLElement;
  private checksEl: HTMLElement;
  private lastResult: SeoResult | null = null;

  constructor(container: HTMLElement) {
    this.panel = this.buildPanel();
    this.scoreEl = this.panel.querySelector(".seo-score-value")!;
    this.scoreBarEl = this.panel.querySelector(".seo-score-bar-fill")!;
    this.checksEl = this.panel.querySelector(".seo-checks")!;

    container.append(this.panel);
  }

  private buildPanel(): HTMLElement {
    const toggleBtn = el("button", {
      class: "seo-toggle",
      type: "button",
    }, ["SEO"]);

    const scoreValue = el("span", { class: "seo-score-value" }, ["—"]);
    const scoreBarTrack = el("div", { class: "seo-score-bar-track" }, [
      el("div", { class: "seo-score-bar-fill" }),
    ]);

    const header = el("div", { class: "seo-header" }, [
      toggleBtn,
      el("div", { class: "seo-header-spacer" }),
      scoreValue,
    ]);

    const scoreBar = el("div", { class: "seo-score-bar" }, [scoreBarTrack]);

    const checks = el("div", { class: "seo-checks" });

    const body = el("div", { class: "seo-body" }, [scoreBar, checks]);

    const panel = el("div", { class: "seo-panel collapsed" }, [header, body]);

    toggleBtn.addEventListener("click", () => {
      panel.classList.toggle("collapsed");
      toggleBtn.textContent = panel.classList.contains("collapsed") ? "SEO" : "SEO ▾";
    });

    return panel;
  }

  /** Run the SEO analysis and update the panel. */
  update(
    frontmatter: FrontmatterData,
    body: string,
    frontmatterSchema: SeoField[],
  ): void {
    const fullContent = serializeFrontmatter(frontmatter, body);
    const result = analyzeSeo(fullContent, frontmatter, frontmatterSchema);
    this.lastResult = result;
    this.renderResult(result);
  }

  private renderResult(result: SeoResult): void {
    this.scoreEl.textContent = `${result.score}`;
    this.scoreEl.className = `seo-score-value score-${this.scoreClass(result.score)}`;
    this.scoreBarEl.className = `seo-score-bar-fill score-${this.scoreClass(result.score)}`;
    this.scoreBarEl.style.width = `${result.score}%`;

    this.checksEl.innerHTML = "";
    for (const check of result.checks) {
      this.checksEl.append(this.renderCheck(check));
    }
  }

  private renderCheck(check: SeoCheck): HTMLElement {
    const icon = this.statusIcon(check.status);
    return el("div", { class: `seo-check status-${check.status}` }, [
      el("span", { class: "seo-check-icon", html: icon }),
      el("div", { class: "seo-check-content" }, [
        el("div", { class: "seo-check-label" }, [check.label]),
        el("div", { class: "seo-check-detail" }, [check.detail]),
      ]),
    ]);
  }

  private statusIcon(status: CheckStatus): string {
    switch (status) {
      case "pass":
        return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><polyline points="20 6 9 17 4 12"/></svg>`;
      case "warn":
        return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`;
      case "fail":
        return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>`;
    }
  }

  private scoreClass(score: number): string {
    if (score >= 80) return "good";
    if (score >= 50) return "ok";
    return "bad";
  }
}
