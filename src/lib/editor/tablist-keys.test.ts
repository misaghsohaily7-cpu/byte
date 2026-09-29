/**
 * tablist-keys.test.ts — Rail F2: pins the tablist arrow-key contract
 * (the same keys a browser tablist supports; anything else is ignored).
 */
import { describe, expect, it } from "vitest";

import { tabAfterKey } from "./tablist-keys";

const TABS = ["BASE", "BUILDER", "STEPS", "SEO"] as const;

describe("Rail F2 — tablist keyboard navigation", () => {
  it("ArrowRight cycles forward and wraps BASE→SEO", () => {
    expect(tabAfterKey(TABS, "BASE", "ArrowRight")).toBe("BUILDER");
    expect(tabAfterKey(TABS, "SEO", "ArrowRight")).toBe("BASE");
  });

  it("ArrowLeft cycles backward and wraps", () => {
    expect(tabAfterKey(TABS, "STEPS", "ArrowLeft")).toBe("BUILDER");
    expect(tabAfterKey(TABS, "BASE", "ArrowLeft")).toBe("SEO");
  });

  it("Home jumps to the first tab, End to the last", () => {
    expect(tabAfterKey(TABS, "STEPS", "Home")).toBe("BASE");
    expect(tabAfterKey(TABS, "BUILDER", "End")).toBe("SEO");
  });

  it("modifier keys, Tab, Enter and space are ignored (null)", () => {
    for (const ignored of ["Tab", "Enter", " ", "ArrowUp", "ArrowDown", "a"]) {
      expect(tabAfterKey(TABS, "BUILDER", ignored)).toBeNull();
    }
  });

  it("an unknown current tab is a no-op (never throws)", () => {
    expect(tabAfterKey(TABS, "NOPE", "ArrowRight")).toBeNull();
    expect(tabAfterKey([], "BASE", "ArrowRight")).toBeNull();
  });
});
