import { mkdir, writeFile, unlink, stat } from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

/**
 * StorageProvider (R4c-1) — pluggable storage for the media library.
 *
 * Media routes use this interface so storage can be replaced in one bounded
 * adapter change. Only the local adapter exists today; setting MEDIA_DRIVER=s3
 * fails fast until an S3 adapter and its integration checks are implemented.
 *
 * LOCAL ADAPTER (current): files live in public/uploads/ — served straight
 * by Next as static assets. EPHEMERAL by nature of the sandbox (cold boots
 * wipe local files): the /admin/media UI carries a permanent Persian banner
 * so permanent content is never accidentally parked here. DB rows (Neon)
 * survive; files do not — that asymmetry is disclosed in the UI by design.
 */

export type StoredObject = {
  key: string;
  url: string;
};

export interface StorageProvider {
  readonly driver: "local" | "s3";
  put(key: string, data: Buffer, mime: string): Promise<StoredObject>;
  delete(key: string): Promise<void>;
  exists(key: string): Promise<boolean>;
}

const UPLOAD_ROOT = path.join(process.cwd(), "public", "uploads");

function safeKey(originalName: string, mime?: string): string {
  const candidate = path.extname(originalName).toLowerCase();
  const mimeExtension: Record<string, string> = {
    "image/jpeg": candidate === ".jpeg" ? ".jpeg" : ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
  };
  const ext = mime && mimeExtension[mime]
    ? mimeExtension[mime]
    : [".jpg", ".jpeg", ".png", ".webp"].includes(candidate) ? candidate : ".bin";
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const rand = crypto.randomBytes(8).toString("hex");
  return `${stamp}-${rand}${ext}`;
}

function localPath(key: string): string {
  if (!/^[a-z0-9][a-z0-9._-]{0,127}$/i.test(key)) {
    throw new Error("invalid_storage_key");
  }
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

/** MEDIA_DRIVER=local (default); s3 is reserved until its adapter exists. */
export function getStorage(): StorageProvider {
  const driver = process.env.MEDIA_DRIVER ?? "local";
  if (driver === "s3") {
    throw new Error("s3 adapter not configured yet — set MEDIA_DRIVER=local (R5 ships the s3 adapter)");
  }
  return new LocalAdapter();
}

export { safeKey };
