import { describe, expect, it } from "vitest";
import { cookModeHref, variationHref } from "./links";
import { guidedModeHref } from "./guided-mode";

describe("recipe variation navigation", () => {
  it("opens Cook Mode for the selected variation", () => {
    expect(cookModeHref("kuku", "classic")).toBe("/recipes/kuku/cook?variation=classic");
  });

  it("encodes route values and returns to the exact variation", () => {
    expect(cookModeHref("کیک", "vanilla cream")).toBe("/recipes/%DA%A9%DB%8C%DA%A9/cook?variation=vanilla%20cream");
    expect(variationHref("kuku", "classic")).toBe("/recipes/kuku/classic");
  });

  it("opens each selected guide while preserving the variation", () => {
    expect(guidedModeHref("pizza", "48h-cold", "bake")).toBe("/recipes/pizza/bake?variation=48h-cold&mode=bake");
    expect(guidedModeHref("coffee", "v60", "brew")).toBe("/recipes/coffee/brew?variation=v60&mode=brew");
  });
});
