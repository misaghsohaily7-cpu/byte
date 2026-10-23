import { describe, expect, it } from "vitest";
import { safeKey } from "./index";

describe("local storage keys", () => {
  it("generates opaque safe names and preserves only supported image extensions", () => {
    const imageKey = safeKey("../../private/Crumb.PNG");
    expect(imageKey).toMatch(/^\d{8}-[a-f0-9]{16}\.png$/);
    expect(imageKey).not.toContain("/");
    expect(safeKey("malicious.svg")).toMatch(/^\d{8}-[a-f0-9]{16}\.bin$/);
    expect(safeKey("misleading.jpg", "image/png")).toMatch(/^\d{8}-[a-f0-9]{16}\.png$/);
  });
});
