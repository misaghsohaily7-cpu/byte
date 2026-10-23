import { describe, expect, it } from "vitest";
import { latestContentUpdate } from "./catalog-last-updated";

describe("latestContentUpdate", () => {
  it("returns the newest valid timestamp regardless of list order", () => {
    expect(latestContentUpdate([
      "2026-10-20T08:00:00.000Z",
      "2026-10-22T17:30:00.000Z",
      "2026-10-21T12:00:00.000Z",
    ])).toBe("2026-10-22T17:30:00.000Z");
  });

  it("ignores missing and invalid dates and returns null for an empty set", () => {
    expect(latestContentUpdate([undefined, "invalid", null])).toBeNull();
    expect(latestContentUpdate(["2026-10-20", "invalid"])).toBe("2026-10-20T00:00:00.000Z");
  });
});
