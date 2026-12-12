import { describe, expect, it } from "vitest";
import {
  MAX_DIRECT_VIDEO_UPLOAD_SIZE,
  MAX_VIDEO_UPLOAD_SIZE,
  sniffVideo,
  validateVideoUpload,
  validateVideoUploadWithBytes,
} from "./validate-video";

const mp4Header = Buffer.from([
  0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d,
]);
const movHeader = Buffer.from([
  0x00, 0x00, 0x00, 0x14, 0x66, 0x74, 0x79, 0x70, 0x71, 0x74, 0x20, 0x20,
]);
const webmHeader = Buffer.from([
  0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81, 0x01, 0x42, 0xf7, 0x81,
]);
const pngHeader = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);

describe("video upload validator", () => {
  it("sniffs MP4, MOV, and WebM magic bytes accurately", () => {
    expect(sniffVideo(mp4Header)).toBe("video/mp4");
    expect(sniffVideo(movHeader)).toBe("video/quicktime");
    expect(sniffVideo(webmHeader)).toBe("video/webm");
    expect(sniffVideo(pngHeader)).toBeNull();
  });

  it("enforces MIME, size, extension, and magic byte order", () => {
    expect(
      validateVideoUpload({ name: "clip.avi", mimeType: "video/x-msvideo", size: 1024 }),
    ).toEqual({ ok: false, error: "invalid_type" });

    expect(
      validateVideoUpload({ name: "clip.mp4", mimeType: "video/mp4", size: 0 }),
    ).toEqual({ ok: false, error: "empty_file" });

    expect(
      validateVideoUpload({
        name: "huge.mp4",
        mimeType: "video/mp4",
        size: MAX_VIDEO_UPLOAD_SIZE + 1,
      }),
    ).toEqual({ ok: false, error: "too_large" });

    expect(
      validateVideoUpload({ name: "clip.exe", mimeType: "video/mp4", size: 1024 }),
    ).toEqual({ ok: false, error: "invalid_extension" });

    expect(
      validateVideoUploadWithBytes({
        name: "spoofed.mp4",
        mimeType: "video/mp4",
        size: pngHeader.length,
        buffer: pngHeader,
      }),
    ).toEqual({ ok: false, error: "magic_mismatch" });

    expect(
      validateVideoUploadWithBytes({
        name: "recipe-reel.mp4",
        mimeType: "video/mp4",
        size: mp4Header.length,
        buffer: mp4Header,
      }),
    ).toEqual({ ok: true, ext: ".mp4", mime: "video/mp4" });

    expect(
      validateVideoUpload(
        { name: "long-tutorial.mp4", mimeType: "video/mp4", size: 120 * 1024 * 1024 },
        MAX_DIRECT_VIDEO_UPLOAD_SIZE,
      ),
    ).toEqual({ ok: true, ext: ".mp4", mime: "video/mp4" });

    expect(
      validateVideoUpload(
        {
          name: "too-long.mp4",
          mimeType: "video/mp4",
          size: MAX_DIRECT_VIDEO_UPLOAD_SIZE + 1,
        },
        MAX_DIRECT_VIDEO_UPLOAD_SIZE,
      ),
    ).toEqual({ ok: false, error: "too_large" });
  });
});
