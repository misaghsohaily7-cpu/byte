/**
 * vertical-context.test.ts (D5) — the PURE id→token resolver (the bug fix)
 * + AA contrast of the on-dark text variants vs the ink bar.
 */
import { describe, expect, it } from "vitest";

import { DEFAULT_VERTICAL_TOKEN, verticalTokenFromQuery, worldParamFrom } from "./vertical-context";
import { contrastRatio, meetsAA } from "./design/contrast";

const lookup = (id: string): string | undefined =>
  ({ bakery: "mustard", pastry: "brand", coffee: "crust", drinks: "blue", cooking: "cooking", health: "health" })[
    id
  ];

describe("D5 — verticalTokenFromQuery (id → color token)", () => {
  it("4. maps every vertical id to its COLOR TOKEN", () => {
    expect(verticalTokenFromQuery("bakery", lookup)).toBe("mustard");
    expect(verticalTokenFromQuery("pastry", lookup)).toBe("brand");
    expect(verticalTokenFromQuery("coffee", lookup)).toBe("crust");
    expect(verticalTokenFromQuery("drinks", lookup)).toBe("blue");
    expect(verticalTokenFromQuery("cooking", lookup)).toBe("cooking");
    expect(verticalTokenFromQuery("health", lookup)).toBe("health");
  });

  it("defaults to mustard for empty/all/unknown", () => {
    expect(verticalTokenFromQuery(null, lookup)).toBe(DEFAULT_VERTICAL_TOKEN);
    expect(verticalTokenFromQuery("", lookup)).toBe("mustard");
    expect(verticalTokenFromQuery("all", lookup)).toBe("mustard");
    expect(verticalTokenFromQuery("nope", lookup)).toBe("mustard");
  });

  it("tolerates a param that is already a theme token", () => {
    expect(verticalTokenFromQuery("crust", lookup)).toBe("crust");
  });

  it("reads the ?world= alias", () => {
    const p = (m: Map<string, string>) => ({ get: (k: string) => m.get(k) ?? null });
    expect(worldParamFrom(p(new Map([["vertical", "bakery"]])))).toBe("bakery");
    expect(worldParamFrom(p(new Map([["world", "pastry"]])))).toBe("pastry");
    expect(worldParamFrom(p(new Map()))).toBeNull();
  });
});

describe("D5 — on-dark text passes AA against the ink bar", () => {
  const INK = "#211a12";
  const ON_DARK: Record<string, string> = {
    mustard: "#f9d371",
    brand: "#ff7a5c",
    crust: "#c99a6e",
    leaf: "#5cc284",
    blue: "#74bdd7",
    olive: "#b7b56a",
    cooking: "#e08a6b",
    health: "#b5d984",
  };

  it("12. every vertical accent reaches >= 4.5:1 on ink", () => {
    for (const [token, hex] of Object.entries(ON_DARK)) {
      expect(meetsAA(hex, INK), `${token} (${hex}) on ink`).toBe(true);
      expect(contrastRatio(hex, INK)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("the OLD crust accent would have failed (why it was lightened)", () => {
    expect(meetsAA("#9a6a44", INK)).toBe(false);
  });

  it("the drinks blue has readable foregrounds in both themes", () => {
    expect(meetsAA("#fffdf6", "#2d718f")).toBe(true);
    expect(meetsAA("#1a1612", "#74bdd7")).toBe(true);
  });
});
