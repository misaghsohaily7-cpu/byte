import { describe, expect, it } from "vitest";
import { isSafeExternalUrl, safeExternalUrl } from "./safe-external-url";

describe("safeExternalUrl", () => {
  it("accepts absolute HTTP and HTTPS URLs and normalizes whitespace", () => {
    expect(safeExternalUrl(" https://example.com/video ")).toBe("https://example.com/video");
    expect(isSafeExternalUrl("http://example.com")).toBe(true);
  });

  it.each([
    "javascript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "file:///etc/passwd",
    "//example.com/path",
    "https://user:password@example.com/",
    "not a url",
    "",
  ])("rejects unsafe or ambiguous URL %s", (value) => {
    expect(safeExternalUrl(value)).toBeNull();
    expect(isSafeExternalUrl(value)).toBe(false);
  });
});
