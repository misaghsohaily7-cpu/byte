import { mkdir, writeFile, unlink, readdir } from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

/**
 * StorageProvider (R4c-1) — pluggable storage for the media library.
 *
 * Owner rule (future-proof): switching to S3-compatible storage later is a
 * CONFIG CHANGE ONLY — implement the same interface in an `s3.ts` adapter
 * and flip MEDIA_DRIVER. Nothing else in the app touches files directly.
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

function safeKey(originalName: string): string {
  const ext = (path.extname(originalName).toLowerCase().match(/^\.[a-z0-9]+$/) ?? [".bin"])[0];
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const rand = crypto.randomBytes(8).toString("hex");
  return `${stamp}-${rand}${ext}`;
}

class LocalAdapter implements StorageProvider {
  readonly driver = "local" as const;

  async put(key: string, data: Buffer): Promise<StoredObject> {
    await mkdir(UPLOAD_ROOT, { recursive: true });
    await writeFile(path.join(UPLOAD_ROOT, key), data);
    return { key, url: `/uploads/${key}` };
  }

  async delete(key: string): Promise<void> {
    try {
      await unlink(path.join(UPLOAD_ROOT, key));
    } catch {
      // already gone — deletion is idempotent
    }
  }

  async exists(key: string): Promise<boolean> {
    try {
      const files = await readdir(UPLOAD_ROOT);
      return files.includes(key);
    } catch {
      return false;
    }
  }
}

/** MEDIA_DRIVER=local (default) | s3 (adapter lands with R5 config). */
export function getStorage(): StorageProvider {
  const driver = process.env.MEDIA_DRIVER ?? "local";
  if (driver === "s3") {
    throw new Error("s3 adapter not configured yet — set MEDIA_DRIVER=local (R5 ships the s3 adapter)");
  }
  return new LocalAdapter();
}

export { safeKey };
