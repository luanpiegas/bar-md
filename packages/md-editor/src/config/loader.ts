import type { MdEditorConfig } from "./types.js";

/**
 * Load md-editor.config.{ts,js,mjs} from the project root, or return null to
 * signal auto-detection. Implemented in Phase 1.
 */
export async function loadConfig(projectRoot: string): Promise<MdEditorConfig | null> {
  void projectRoot;
  return null;
}
