import type { PreviewProvider, PreviewContext } from "./types.js";

/**
 * Spawns or attaches to an `astro dev` server and maps content files to their
 * preview routes. Implemented in Phase 2.
 */
export class AstroPreviewProvider implements PreviewProvider {
  readonly name = "astro";
  constructor(private readonly ctx: PreviewContext) {}
  async start(): Promise<{ baseUrl: string }> {
    throw new Error("AstroPreviewProvider.start: not implemented yet (Phase 2)");
  }
  async stop(): Promise<void> {}
  urlFor(_filePath: string): string | null {
    throw new Error("AstroPreviewProvider.urlFor: not implemented yet (Phase 2)");
  }
}
