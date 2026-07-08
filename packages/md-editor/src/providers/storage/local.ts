import type { StorageProvider, StorageSaveInput, StorageSaveResult, StorageEntry } from "./types.js";

/**
 * Writes uploaded files into a local directory of the project and serves them
 * at a configurable URL prefix. The only storage provider in v1.
 */
export class LocalStorageProvider implements StorageProvider {
  readonly name = "local";
  constructor(
    private readonly opts: { dir: string; urlPrefix: string },
  ) {}

  async save(_input: StorageSaveInput): Promise<StorageSaveResult> {
    throw new Error("LocalStorageProvider.save: not implemented yet (Phase 4)");
  }
  async list(): Promise<StorageEntry[]> {
    throw new Error("LocalStorageProvider.list: not implemented yet (Phase 4)");
  }
  async delete(_name: string): Promise<void> {
    throw new Error("LocalStorageProvider.delete: not implemented yet (Phase 4)");
  }
}
