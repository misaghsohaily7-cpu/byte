import { describe, expect, it } from "vitest";
import { isSafeMediaUrl } from "./safe-media-url";

describe("isSafeMediaUrl", () => {
  it("accepts site-relative paths and https URLs", () => {
    for (const good of [
      "/uploads/product.webp",
      "/brand/byte-icon.png",
      "/img/pizza.jpg",
      "https://cdn.byte.food/images/bread.webp",
    ]) {
      expect(isSafeMediaUrl(good), good).toBe(true);
    }
  });

  it("rejects dangerous schemes, http, protocol-relative, and malformed URLs", () => {
    for (const bad of [
      "",
      "   ",
      "javascript:alert(1)",
      "JAVASCRIPT:alert(1)",
      "data:image/svg+xml,<svg onload=alert(1)>",
      "vbscript:msgbox(1)",
      "http://example.com/image.png",
      "//evil.example.com/image.png",
      "/\\evil.example.com/image.png",
      "https://user:pass@cdn.byte.food/x.png",
      "relative/without/slash.png",
      "/uploads/bad\nheader.png",
    ]) {
      expect(isSafeMediaUrl(bad), bad).toBe(false);
    }
  });
});
