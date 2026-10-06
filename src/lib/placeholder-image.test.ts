/**
 * placeholder-image.test.ts (D1) — the public "never a fake photo" predicate.
 */
import { describe, expect, it } from "vitest";

import { isPlaceholderImage } from "./placeholder-image";

describe("D1 — isPlaceholderImage", () => {
  it("treats empty / the Z logo as placeholders", () => {
    expect(isPlaceholderImage("")).toBe(true);
    expect(isPlaceholderImage("   ")).toBe(true);
    expect(isPlaceholderImage(null)).toBe(true);
    expect(isPlaceholderImage(undefined)).toBe(true);
    expect(isPlaceholderImage("/logo.svg")).toBe(true);
    expect(isPlaceholderImage("/placeholder.svg")).toBe(true);
    expect(isPlaceholderImage("/uploads/my-placeholder.jpg")).toBe(true);
  });

  it("keeps real illustrations + photos", () => {
    expect(isPlaceholderImage("/img/napoletana-pizza.svg")).toBe(false);
    expect(isPlaceholderImage("/uploads/step-1.jpg")).toBe(false);
  });
});
