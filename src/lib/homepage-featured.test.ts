import { describe, expect, it } from "vitest";
import { pickRandomFeatured } from "./homepage-featured";

describe("homepage featured recipe selection", () => {
  it("returns no recipe when there are no public candidates", () => {
    expect(pickRandomFeatured([], () => 0.5)).toBeUndefined();
  });

  it("selects a candidate from the random position", () => {
    const candidates = ["bread", "soup", "pizza"];
    expect(pickRandomFeatured(candidates, () => 0)).toBe("bread");
    expect(pickRandomFeatured(candidates, () => 0.5)).toBe("soup");
    expect(pickRandomFeatured(candidates, () => 0.99)).toBe("pizza");
  });

  it("bounds an out-of-range random value safely", () => {
    expect(pickRandomFeatured(["bread", "soup"], () => 1)).toBe("soup");
    expect(pickRandomFeatured(["bread", "soup"], () => -1)).toBe("bread");
  });
});
