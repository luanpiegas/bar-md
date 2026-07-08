import type { PreviewProvider } from "./types.js";

/**
 * Fallback: renders markdown to HTML in-process when no SSG dev server is
 * available. Implemented in Phase 2.
 */
export class StaticFallbackProvider implements PreviewProvider {
  readonly name = "static";
  async start(): Promise<{ baseUrl: string }> {
    throw new Error("StaticFallbackProvider.start: not implemented yet (Phase 2)");
  }
  async stop(): Promise<void> {}
  urlFor(_filePath: string): string | null {
    throw new Error("StaticFallbackProvider.urlFor: not implemented yet (Phase 2)");
  }
}
