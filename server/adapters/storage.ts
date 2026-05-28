/**
 * Storage Adapter — portability layer
 *
 * To swap storage backends when self-hosting:
 *   1. Implement IStorageAdapter
 *   2. Set STORAGE_DRIVER=<your-driver> in .env
 *   3. Register your implementation in the factory below
 *
 * Built-in drivers:
 *   manus   — Manus Forge presigned S3 proxy (default)
 *   s3      — Direct AWS S3 (requires AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_S3_BUCKET, AWS_REGION)
 *   r2      — Cloudflare R2 (requires CF_ACCOUNT_ID, CF_R2_ACCESS_KEY, CF_R2_SECRET_KEY, CF_R2_BUCKET)
 *   local   — Local filesystem (for development only — NOT for production)
 */

// ── Interface ─────────────────────────────────────────────────────────────────

export interface StoragePutResult {
  key: string;
  /** Publicly accessible URL or app-relative path */
  url: string;
}

export interface IStorageAdapter {
  /**
   * Upload bytes to storage.
   * @param key  Relative storage key (e.g. "builds/123/CLAUDE.md")
   * @param data File content as Buffer, Uint8Array, or string
   * @param contentType MIME type (e.g. "text/markdown")
   */
  put(key: string, data: Buffer | Uint8Array | string, contentType?: string): Promise<StoragePutResult>;

  /**
   * Get a URL to access a stored object.
   * @param key  Relative storage key
   * @param expiresIn Seconds until the URL expires (for presigned URLs)
   */
  getUrl(key: string, expiresIn?: number): Promise<string>;
}

// ── Manus proxy adapter (default) ────────────────────────────────────────────

import { storagePut, storageGet } from "../storage";

class ManusStorageAdapter implements IStorageAdapter {
  async put(key: string, data: Buffer | Uint8Array | string, contentType?: string): Promise<StoragePutResult> {
    return storagePut(key, data, contentType);
  }

  async getUrl(key: string, _expiresIn?: number): Promise<string> {
    // Manus proxy does not support custom expiry — use storageGetSignedUrl for presigned URLs
    const result = await storageGet(key);
    return result.url;
  }
}

// ── Future adapters ───────────────────────────────────────────────────────────
//
// Example — Direct AWS S3:
//   import { S3Client, PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
//   import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
//   class S3Adapter implements IStorageAdapter { ... }
//
// Example — Cloudflare R2 (S3-compatible):
//   class R2Adapter implements IStorageAdapter { ... }
//
// Example — Local filesystem (dev only):
//   class LocalAdapter implements IStorageAdapter { ... }

// ── Factory ───────────────────────────────────────────────────────────────────

function createStorageAdapter(): IStorageAdapter {
  const driver = process.env.STORAGE_DRIVER ?? "manus";
  switch (driver) {
    case "manus":
      return new ManusStorageAdapter();
    // case "s3":    return new S3Adapter();
    // case "r2":    return new R2Adapter();
    // case "local": return new LocalAdapter();
    default:
      console.warn(`[Storage] Unknown STORAGE_DRIVER="${driver}", falling back to manus`);
      return new ManusStorageAdapter();
  }
}

export const storageAdapter = createStorageAdapter();
