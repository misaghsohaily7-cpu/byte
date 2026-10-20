import { describe, expect, it } from "vitest";
import { cookModeHref, variationHref } from "./links";

describe("recipe variation navigation", () => {
  it("opens Cook Mode for the selected variation", () => {
    expect(cookModeHref("kuku", "classic")).toBe("/recipes/kuku/cook?variation=classic");
  });

  it("encodes route values and returns to the exact variation", () => {
    expect(cookModeHref("کیک", "vanilla cream")).toBe("/recipes/%DA%A9%DB%8C%DA%A9/cook?variation=vanilla%20cream");
    expect(variationHref("kuku", "classic")).toBe("/recipes/kuku/classic");
  });
});
