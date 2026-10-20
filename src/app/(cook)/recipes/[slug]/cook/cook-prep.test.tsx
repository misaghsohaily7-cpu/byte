/**
 * cook-prep.test.tsx (CM1) — SSR: the mode-aware scaler control per measure
 * mode, the live checklist, and the no-formula neutral state.
 */
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/data/client", () => ({
  getIngredient: (id: string) => ({ id, name_fa: "آرد", name_en: "Flour" }),
}));

import { PrepPanel } from "./cook-screen";
import type { ScaledRow } from "@/lib/cook/scaler";

const clean = (h: string) => h.replace(/<!-- -->/g, "");
const noop = () => {};
const setTarget = () => {};
const rows: ScaledRow[] = [
  { ingredient: "bread-flour", amount: 100, scaled: 500, displayUnit: "g" },
  { ingredient: "water", amount: 65, scaled: 325, displayUnit: "g" },
];

const render = (props: Partial<React.ComponentProps<typeof PrepPanel>>) =>
  clean(
    renderToString(
      <PrepPanel
        isFa={false}
        mode="standard"
        hasRows
        target={{ servings: 4 }}
        setTarget={setTarget}
        scaled={rows}
        checked={new Set()}
        onToggle={noop}
        onStart={noop}
        {...props}
      />,
    ),
  );

describe("CM1 — prep scaler is mode-aware", () => {
  it("9a. bakers → pieces + weight-per-piece controls", () => {
    const html = render({ mode: "bakers", target: { pieces: 2, weightPerPieceG: 500 } });
    expect(html).toContain('aria-label="Increase pieces"');
    expect(html).toContain('aria-label="Increase weight"');
  });

  it("9b. standard → servings stepper", () => {
    const html = render({ mode: "standard", target: { servings: 4 } });
    expect(html).toContain('aria-label="Increase servings"');
  });

  it("9c. ratio → cups stepper", () => {
    const html = render({ mode: "ratio", target: { cups: 1 } });
    expect(html).toContain('aria-label="Increase cups"');
  });

  it("4. no formula → scaler hidden, neutral note, names-only checklist", () => {
    const html = render({ hasRows: false, scaled: [] });
    expect(html).not.toContain('aria-label="Increase servings"');
    expect(html).toContain("no numeric formula");
    expect(html).toContain("No ingredients are available");
  });

  it("checklist shows the scaled amount + unit live", () => {
    const html = render({});
    expect(html).toContain("500");
    expect(html).toContain("g");
    expect(html).toContain("Flour");
  });

  it("does not allow starting an empty recipe", () => {
    const html = render({ stepsAvailable: false });
    expect(html).toContain("disabled");
    expect(html).toContain("This recipe has no cooking steps yet.");
  });
});
