/**
 * A storage backend for uploaded media (images, etc.).
 *
 * v1 ships only {@link LocalStorageProvider}. S3, Cloudinary, etc. can be
 * added later by implementing this interface and registering it in config.
 */
export interface StorageProvider {
  readonly name: string;
  /** Save a buffer and return a markdown-referable URL (relative or absolute). */
  save(input: StorageSaveInput): Promise<StorageSaveResult>;
  list(): Promise<StorageEntry[]>;
  delete(name: string): Promise<void>;
}

export interface StorageSaveInput {
  /** Suggested filename (may be sanitized or renamed by the provider). */
  filename: string;
  /** Raw bytes of the file. */
  data: Uint8Array;
  /** MIME type if known. */
  mimeType?: string;
}

export interface StorageSaveResult {
  /** The URL to use inside markdown, e.g. "/images/foo.png". */
  url: string;
  /** The final filename the provider stored. */
  name: string;
}

export interface StorageEntry {
  name: string;
  url: string;
  size: number;
}
