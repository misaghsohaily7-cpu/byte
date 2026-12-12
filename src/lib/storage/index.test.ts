import { describe, expect, it } from "vitest";
import { safeKey } from "./index";

describe("local storage keys", () => {
  it("generates opaque safe names and preserves only supported image and video extensions", () => {
    const imageKey = safeKey("../../private/Crumb.PNG");
    expect(imageKey).toMatch(/^\d{8}-[a-f0-9]{16}\.png$/);
    expect(imageKey).not.toContain("/");
    expect(safeKey("malicious.svg")).toMatch(/^\d{8}-[a-f0-9]{16}\.bin$/);
    expect(safeKey("misleading.jpg", "image/png")).toMatch(/^\d{8}-[a-f0-9]{16}\.png$/);
    expect(safeKey("clip.mp4", "video/mp4")).toMatch(/^\d{8}-[a-f0-9]{16}\.mp4$/);
    expect(safeKey("reel.webm", "video/webm")).toMatch(/^\d{8}-[a-f0-9]{16}\.webm$/);
    expect(safeKey("demo.mov", "video/quicktime")).toMatch(/^\d{8}-[a-f0-9]{16}\.mov$/);
  });
});
