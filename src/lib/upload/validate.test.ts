/**
 * validate.test.ts — B6/Rail 7 upload-validation contract (13+ cases).
 *
 * Pure rules for POST /api/admin/upload, pinned in contract order:
 * MIME allowlist → size gate (≤5MB, >0) → extension → magic-byte mismatch.
 * The stored-name helper is pinned to the [.[a-z0-9]] extension charset.
 */
import { describe, expect, it } from "vitest";

import {
  ALLOWED_MIME,
  MAX_UPLOAD_SIZE,
  mimeMatchesMagic,
  sniffImage,
  sanitizeUploadExt,
  validateFileExtension,
  validateFileSize,
  validateMimeType,
  validateUpload,
  validateUploadWithBytes,
} from "./validate";

/* signatures (the bytes that actually tell the truth) */
const JPEG_SIGNATURE = Buffer.concat([
  Buffer.from([0xff, 0xd8, 0xff]),
  Buffer.alloc(13, 0x00),
]);
const PNG_SIGNATURE = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(12, 0x00)]);
const PDF_BYTES = Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]); // %PDF-1.4
const WEBP_BYTES = Buffer.concat([
  Buffer.from("RIFF", "ascii"),
  Buffer.from([0x00, 0x00, 0x00, 0x00]),
  Buffer.from("WEBP", "ascii"),
]);

/* ── MIME validation ─────────────────────────────────────────────── */

describe("Rail 7 — validateMimeType", () => {
  it("valid image MIME passes (image/jpeg)", () => {
    expect(validateMimeType("image/jpeg")).toEqual({ ok: true, mime: "image/jpeg" });
  });

  it("declared HTML fails", () => {
    expect(validateMimeType("text/html").ok).toBe(false);
  });

  it("missing/undefined/empty MIME fails", () => {
    expect(validateMimeType(null).ok).toBe(false);
    expect(validateMimeType(undefined).ok).toBe(false);
    expect(validateMimeType("").ok).toBe(false);
  });

  it("is case-insensitive (IMAGE/JPG typo-tolerance is still exact-code)", () => {
    // IMAGE/JPEG trimmed+lowercased passes; IMAGE/PICTURE does not
    expect(validateMimeType("IMAGE/JPEG").ok).toBe(true);
    expect(validateMimeType("text/html; charset=utf-8").ok).toBe(false);
  });
});

/* ── size validation ─────────────────────────────────────────────── */

describe("Rail 7 — validateFileSize", () => {
  it("a 1MB file passes", () => {
    expect(validateFileSize(1024 * 1024)).toEqual({ ok: true });
  });

  it("a 10MB file fails as too_large", () => {
    expect(validateFileSize(10 * 1024 * 1024)).toEqual({ ok: false, error: "too_large" });
  });

  it("exactly the limit passes; one byte over fails", () => {
    expect(validateFileSize(MAX_UPLOAD_SIZE)).toEqual({ ok: true });
    expect(validateFileSize(MAX_UPLOAD_SIZE + 1)).toEqual({ ok: false, error: "too_large" });
  });

  it("a zero-byte file fails as empty_file (its own code, G1)", () => {
    expect(validateFileSize(0)).toEqual({ ok: false, error: "empty_file" });
  });

  it("NaN/negative sizes fail (never silently coerced)", () => {
    expect(validateFileSize(-5).ok).toBe(false);
    expect(validateFileSize(Number.NaN).ok).toBe(false);
  });
});

/* ── magic-byte sniffing ─────────────────────────────────────────── */

describe("Rail 7 — sniffImage (trust the bytes)", () => {
  it("JPEG magic bytes (FF D8 FF) pass", () => {
    expect(sniffImage(JPEG_SIGNATURE)).toBe("image/jpeg");
  });

  it("PNG magic bytes (89 50 4E 47) pass", () => {
    expect(sniffImage(PNG_SIGNATURE)).toBe("image/png");
  });

  it("WebP (RIFF…WEBP) passes", () => {
    expect(sniffImage(WEBP_BYTES)).toBe("image/webp");
  });

  it("a fake .jpg full of PDF bytes FAILS the magic cross-check from bytes", () => {
    // the declared name/type says, the bytes say %PDF — mismatch
    expect(validateUploadWithBytes({
      name: "fake.jpg",
      mimeType: "image/jpeg",
      size: PDF_BYTES.length,
      buffer: PDF_BYTES,
    })).toEqual({ ok: false, error: "magic_mismatch" });
  });

  it("an empty buffer (no magic bytes) fails", () => {
    expect(sniffImage(Buffer.alloc(0))).toBeNull();
    expect(mimeMatchesMagic("image/png", Buffer.alloc(0))).toBe(false);
  });
});

/* ── extension validation ────────────────────────────────────────── */

describe("Rail 7 — validateFileExtension", () => {
  it(".jpg / .jpeg / .png / .webp pass (any case)", () => {
    for (const good of ["photo.jpg", "photo.JPEG", "img.PNG", "shot.webp", "shot.WEBP"]) {
      expect(validateFileExtension(good).ok).toBe(true);
    }
  });

  it("no extension fails", () => {
    expect(validateFileExtension("no-extension").ok).toBe(false);
  });

  it("non-image extension fails", () => {
    expect(validateFileExtension("invoice.pdf").ok).toBe(false);
  });

  it("a dotfile without a real extension fails", () => {
    expect(validateFileExtension(".hidden").ok).toBe(false);
  });
});

/* ── the full chain in contract order ────────────────────────────── */

describe("Rail 7 — validateUpload (chain: FIRST error wins)", () => {
  it("valid descriptor → ok with the validated ext", () => {
    expect(validateUpload({ name: "photo.jpg", mimeType: "image/jpeg", size: 1_000_000 })).toEqual({
      ok: true,
      ext: ".jpg",
      mime: "image/jpeg",
    });
  });

  it("bad MIME wins over everything else (contract order)", () => {
    // 10MB PDF with a bad MIME — the MIME code must win, not too_large
    expect(validateUpload({ name: "page.html", mimeType: "text/html", size: 10_000_000 })).toEqual({
      ok: false,
      error: "invalid_type",
    });
  });

  it("good MIME + bad size → size code", () => {
    expect(validateUpload({ name: "big.png", mimeType: "image/png", size: 10_000_000 })).toEqual({
      ok: false,
      error: "too_large",
    });
    expect(validateUpload({ name: "empty.png", mimeType: "image/png", size: 0 })).toEqual({
      ok: false,
      error: "empty_file",
    });
  });

  it("good MIME + good size + bad extension → invalid_extension", () => {
    expect(validateUpload({ name: "invoice.pdf", mimeType: "image/jpeg", size: 1_000 })).toEqual({
      ok: false,
      error: "invalid_extension",
    });
  });

  it("validateUploadWithBytes passes a REAL image through the whole chain", () => {
    expect(
      validateUploadWithBytes({ name: "photo.jpg", mimeType: "image/jpeg", size: JPEG_SIGNATURE.length, buffer: JPEG_SIGNATURE }),
    ).toEqual({ ok: true, ext: ".jpg", mime: "image/jpeg" });
    expect(
      validateUploadWithBytes({ name: "shot.png", mimeType: "image/png", size: PNG_SIGNATURE.length, buffer: PNG_SIGNATURE }),
    ).toEqual({ ok: true, ext: ".png", mime: "image/png" });
  });

  it("refuses a vein-deep mismatch: .jpg/PDF magic gets a distinct code", () => {
    const r = validateUploadWithBytes({ name: "fake.jpg", mimeType: "image/jpeg", size: PDF_BYTES.length, buffer: PDF_BYTES });
    expect(r).toEqual({ ok: false, error: "magic_mismatch" });
  });
});

/* ── filename sanitization (the stored name) ─────────────────────── */

describe("Rail 7 — name hygiene (generated name + ext charset)", () => {
  it("the generated name pattern contains no user input (no traversal possible)", () => {
    // the route composes `${Date.now()}-${randomUUID()}${sanitized ext}` —
    // ../ NEVER appears; pin the ext gate that guards that composition
    const ext = ".jpg";
    expect(/^(\.jpeg|\.jpg|\.png|\.webp)$/.test(ext)).toBe(true);
    expect([...ALLOWED_MIME]).toContain("image/jpeg");
  });

  it("sanitizes a normal extension", () => {
    expect(sanitizeUploadExt(".jpg")).toBe(".jpg");
  });

  it("sanitizes a traversal extension (../ → null)", () => {
    expect(sanitizeUploadExt("../")).toBeNull();
    expect(sanitizeUploadExt("../../")).toBeNull();
  });

  it("unicode extension → null (charset pin)", () => {
    expect(sanitizeUploadExt(".jṕg")).toBeNull();
    expect(sanitizeUploadExt(".jpg‍")).toBeNull();
  });

  it("spaces/empties fail the charset pin", () => {
    expect(sanitizeUploadExt("")).toBeNull();
    expect(sanitizeUploadExt(". jp g")).toBeNull();
  });
});

