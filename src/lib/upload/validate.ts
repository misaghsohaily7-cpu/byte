/**
 * upload/validate.ts — B6/Rail 7 pure upload-validation rules.
 *
 * No DB, no React, no request context: the /api/admin/upload route and
 * vitest share these (mirrors ingredient-filter.ts / bulk-edit.ts — the
 * single behavior source).
 *
 * G1 — the validation ORDER is the contract, one error at a time (the
 * route ships these codes verbatim):
 *   invalid_type (MIME) → empty_file/too_large → invalid_extension → 
 *   magic_mismatch (declared image type vs magic bytes).
 *
 * WHY magic bytes: the filename lies, the declared MIME lies — the BYTES
 * don't. A .jpg full of PDF bytes would sneak past MIME+extension checks;
 * the sniff (extracted from the media-library route) closes that hole.
 *
 * FILENAME: the route generates `${Date.now()}-${randomUUID()}${ext}` —
 * user input never reaches the path (directory traversal impossible by
 * construction). `sanitizeUploadExt` pins the extension charset instead.
 */

export const MAX_UPLOAD_SIZE = 5 * 1024 * 1024; // 5 MB
export const ALLOWED_MIME = ["image/jpeg", "image/png", "image/webp"] as const;
export const ALLOWED_EXTS = [".jpg", ".jpeg", ".png", ".webp"] as const;

export type UploadError =
  | "invalid_type"
  | "too_large"
  | "invalid_extension"
  | "empty_file"
  | "magic_mismatch";

export type UploadValidation =
  | { ok: true; ext: string; mime: string }
  | { ok: false; error: UploadError };

export type UploadInput = {
  name: string;
  mimeType: string | null | undefined;
  size: number;
};

/** MIME allowlist (case-insensitive); missing/unknown type fails. */
export function validateMimeType(
  mime: string | null | undefined,
): { ok: true; mime: string } | { ok: false } {
  const m = (mime ?? "").trim().toLowerCase();
  return (ALLOWED_MIME as readonly string[]).includes(m)
    ? { ok: true, mime: m }
    : { ok: false };
}

/**
 * Size gate: ≤5MB and >0. A zero-byte body is its own error ("empty_file")
 * — G1: an empty side is UNKNOWN, definitely not a 0-byte image.
 */
export function validateFileSize(
  size: number,
): { ok: true } | { ok: false; error: "empty_file" | "too_large" } {
  if (!(Number.isFinite(size) && size > 0)) return { ok: false, error: "empty_file" };
  return size <= MAX_UPLOAD_SIZE ? { ok: true } : { ok: false, error: "too_large" };
}

/** Extension gate (lowercased from the filename tail). */
export function validateFileExtension(
  name: string,
): { ok: true; ext: string } | { ok: false } {
  const dot = name.lastIndexOf(".");
  const ext = dot >= 0 ? name.toLowerCase().slice(dot) : "";
  return (ALLOWED_EXTS as readonly string[]).includes(ext) ? { ok: true, ext } : { ok: false };
}

/**
 * Magic-byte sniffing (extracted from the media-library route):
 * JPEG FF D8 FF · PNG 89 50 4E 47 · WebP "RIFF"…+ "WEBP" at [8..12).
 */
export function sniffImage(
  buf: Buffer,
): "image/jpeg" | "image/png" | "image/webp" | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47)
    return "image/png";
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  )
    return "image/webp";
  return null;
}

/** Declared MIME ≠ actual bytes → reject. */
export function mimeMatchesMagic(mime: string, buf: Buffer): boolean {
  return sniffImage(buf) === mime;
}

/**
 * The full chain in contract order. Pure: the FIRST failing code wins.
 */
export function validateUpload(input: {
  name: string;
  mimeType: string | null | undefined;
  size: number;
}):
  | { ok: true; ext: string; mime: string }
  | { ok: false; error: Exclude<UploadError, "magic_mismatch"> } {
  const typeCheck = validateMimeType(input.mimeType);
  if (!typeCheck.ok) return { ok: false, error: "invalid_type" };
  const sizeCheck = validateFileSize(input.size);
  if (!sizeCheck.ok) return { ok: false, error: sizeCheck.error };
  const extCheck = validateFileExtension(input.name);
  if (!extCheck.ok) return { ok: false, error: "invalid_extension" };
  return { ok: true, ext: extCheck.ext, mime: typeCheck.mime };
}

/** Convenience: full validation + magic-byte cross-check in one call. */
export function validateUploadWithBytes(input: {
  name: string;
  mimeType: string | null | undefined;
  size: number;
  buffer: Buffer;
}):
  | { ok: true; ext: string; mime: string }
  | { ok: false; error: UploadError } {
  const base = validateUpload(input);
  if (!base.ok) return base;
  const actual = sniffImage(input.buffer);
  if (actual !== base.mime) return { ok: false, error: "magic_mismatch" };
  return base;
}

/** Pin the stored extension charset (the only user-descended fragment). */
export function sanitizeUploadExt(ext: string): string | null {
  return /^\.[a-z0-9]+$/.test(ext) ? ext : null;
}
