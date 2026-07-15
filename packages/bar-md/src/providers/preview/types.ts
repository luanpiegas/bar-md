/**
 * A preview backend that produces a URL to view the rendered post.
 *
 * v1 ships {@link AstroPreviewProvider} (spawns/attaches to `astro dev`) and a
 * {@link StaticFallbackProvider} (renders markdown to HTML in-process) used when
 * no SSG is detected.
 */
export interface PreviewProvider {
  readonly name: string;
  /**
   * Start the provider (e.g. spawn a dev server). Returns the base URL the
   * editor should iframe.
   */
  start(): Promise<{ baseUrl: string }>;
  /** Stop any spawned processes. */
  stop(): Promise<void>;
  /**
   * Map a markdown file path (relative to project root) to a preview URL, or
   * null if the provider cannot preview this file.
   */
  urlFor(filePath: string): string | null;
}

export type PreviewProviderFactory = (ctx: PreviewContext) => PreviewProvider;

export interface PreviewContext {
  /** Absolute path of the project root. */
  projectRoot: string;
  /** Resolved editor config. */
  config: unknown;
  /** Logger. */
  log: (msg: string) => void;
}
