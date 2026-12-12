export const MAX_VIDEO_UPLOAD_SIZE = 50 * 1024 * 1024; // 50 MB (local/multipart upload)
export const MAX_DIRECT_VIDEO_UPLOAD_SIZE = 250 * 1024 * 1024; // 250 MB (direct S3/R2/Arvan presigned PUT)
export const ALLOWED_VIDEO_MIME = [
  "video/mp4",
  "video/webm",
  "video/quicktime",
] as const;
export const ALLOWED_VIDEO_EXTS = [".mp4", ".webm", ".mov"] as const;

export type VideoUploadError =
  | "invalid_type"
  | "too_large"
  | "invalid_extension"
  | "empty_file"
  | "magic_mismatch";

export type VideoUploadValidation =
  | { ok: true; ext: string; mime: string }
  | { ok: false; error: VideoUploadError };

export function validateVideoMimeType(
  mime: string | null | undefined,
): { ok: true; mime: string } | { ok: false } {
  const m = (mime ?? "").trim().toLowerCase();
  return (ALLOWED_VIDEO_MIME as readonly string[]).includes(m)
    ? { ok: true, mime: m }
    : { ok: false };
}

export function validateVideoFileSize(
  size: number,
  maxBytes: number = MAX_VIDEO_UPLOAD_SIZE,
): { ok: true } | { ok: false; error: "empty_file" | "too_large" } {
  if (!(Number.isFinite(size) && size > 0)) return { ok: false, error: "empty_file" };
  return size <= maxBytes ? { ok: true } : { ok: false, error: "too_large" };
}

export function validateVideoFileExtension(
  name: string,
): { ok: true; ext: string } | { ok: false } {
  const dot = name.lastIndexOf(".");
  const ext = dot >= 0 ? name.toLowerCase().slice(dot) : "";
  return (ALLOWED_VIDEO_EXTS as readonly string[]).includes(ext)
    ? { ok: true, ext }
    : { ok: false };
}

/**
 * Sniffs video container magic bytes:
 * - WebM/EBML: 1A 45 DF A3 at [0..4)
 * - ISO BMFF (MP4 / MOV): "ftyp" at [4..8), with "qt  " brand at [8..12) for QuickTime MOV
 */
export function sniffVideo(
  buf: Buffer,
): "video/mp4" | "video/webm" | "video/quicktime" | null {
  if (buf.length < 12) return null;
  if (
    buf[0] === 0x1a &&
    buf[1] === 0x45 &&
    buf[2] === 0xdf &&
    buf[3] === 0xa3
  ) {
    return "video/webm";
  }
  if (buf.subarray(4, 8).toString("ascii") === "ftyp") {
    const brand = buf.subarray(8, 12).toString("ascii");
    return brand === "qt  " ? "video/quicktime" : "video/mp4";
  }
  return null;
}

export function validateVideoUpload(
  input: {
    name: string;
    mimeType: string | null | undefined;
    size: number;
  },
  maxBytes: number = MAX_VIDEO_UPLOAD_SIZE,
):
  | { ok: true; ext: string; mime: string }
  | { ok: false; error: Exclude<VideoUploadError, "magic_mismatch"> } {
  const typeCheck = validateVideoMimeType(input.mimeType);
  if (!typeCheck.ok) return { ok: false, error: "invalid_type" };
  const sizeCheck = validateVideoFileSize(input.size, maxBytes);
  if (!sizeCheck.ok) return { ok: false, error: sizeCheck.error };
  const extCheck = validateVideoFileExtension(input.name);
  if (!extCheck.ok) return { ok: false, error: "invalid_extension" };
  return { ok: true, ext: extCheck.ext, mime: typeCheck.mime };
}

export function validateVideoUploadWithBytes(input: {
  name: string;
  mimeType: string | null | undefined;
  size: number;
  buffer: Buffer;
}): VideoUploadValidation {
  const base = validateVideoUpload(input);
  if (!base.ok) return base;
  const actual = sniffVideo(input.buffer);
  if (!actual) return { ok: false, error: "magic_mismatch" };
  if (base.mime === "video/webm" && actual !== "video/webm") {
    return { ok: false, error: "magic_mismatch" };
  }
  if (base.mime === "video/mp4" && actual !== "video/mp4") {
    return { ok: false, error: "magic_mismatch" };
  }
  if (base.mime === "video/quicktime" && actual !== "video/quicktime" && actual !== "video/mp4") {
    return { ok: false, error: "magic_mismatch" };
  }
  return base;
}
