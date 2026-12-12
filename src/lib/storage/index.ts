import { mkdir, writeFile, unlink, stat } from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { S3Adapter, assertSafeStorageKey, resolveS3Config } from "./s3";

/**
 * StorageProvider (R4c-1) — pluggable storage for the media library.
 *
 * Media routes use this interface so storage can be replaced in one bounded
 * adapter change.
 *
 * LOCAL ADAPTER (default): files live in public/uploads/ — served straight
 * by Next as static assets.
 * S3 ADAPTER (`MEDIA_DRIVER=s3`): S3-compatible object storage (Cloudflare R2,
 * ArvanCloud S3, AWS S3, MinIO) signed with AWS SigV4.
 */

export type StoredObject = {
  key: string;
  url: string;
};

export type PresignedPutResult = {
  key: string;
  uploadUrl: string;
  publicUrl: string;
  headers: Record<string, string>;
  expiresIn: number;
};

export interface StorageProvider {
  readonly driver: "local" | "s3";
  put(key: string, data: Buffer, mime: string): Promise<StoredObject>;
  delete(key: string): Promise<void>;
  exists(key: string): Promise<boolean>;
  presignPut?(key: string, mime: string, expiresInSeconds?: number): PresignedPutResult;
}

const UPLOAD_ROOT = path.join(process.cwd(), "public", "uploads");

function safeKey(originalName: string, mime?: string): string {
  const candidate = path.extname(originalName).toLowerCase();
  const mimeExtension: Record<string, string> = {
    "image/jpeg": candidate === ".jpeg" ? ".jpeg" : ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "video/mp4": ".mp4",
    "video/webm": ".webm",
    "video/quicktime": ".mov",
  };
  const ext = mime && mimeExtension[mime]
    ? mimeExtension[mime]
    : [".jpg", ".jpeg", ".png", ".webp", ".mp4", ".webm", ".mov"].includes(candidate) ? candidate : ".bin";
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const rand = crypto.randomBytes(8).toString("hex");
  return `${stamp}-${rand}${ext}`;
}

function localPath(key: string): string {
  assertSafeStorageKey(key);
  return path.join(UPLOAD_ROOT, key);
}

class LocalAdapter implements StorageProvider {
  readonly driver = "local" as const;

  async put(key: string, data: Buffer): Promise<StoredObject> {
    await mkdir(UPLOAD_ROOT, { recursive: true });
    await writeFile(localPath(key), data, { flag: "wx" });
    return { key, url: `/uploads/${key}` };
  }

  async delete(key: string): Promise<void> {
    try {
      await unlink(localPath(key));
    } catch {
      // already gone — deletion is idempotent
    }
  }

  async exists(key: string): Promise<boolean> {
    try {
      const info = await stat(localPath(key));
      return info.isFile();
    } catch {
      return false;
    }
  }
}

/** MEDIA_DRIVER=local (default) or "s3" (R2 / ArvanCloud / AWS S3 / MinIO). */
export function getStorage(): StorageProvider {
  const driver = (process.env.MEDIA_DRIVER ?? "local").trim().toLowerCase();
  if (driver === "s3") {
    return new S3Adapter(resolveS3Config());
  }
  if (driver === "local") {
    return new LocalAdapter();
  }
  throw new Error("unsupported_media_driver");
}

export { safeKey };
