/**
 * repeater-sections.test.tsx (D3) — empty optional sections collapse to a
 * slim add-chip; sections WITH rows render expanded exactly as before.
 */
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { EquipmentSection, NutritionSection } from "./repeater-sections";

const clean = (h: string) => h.replace(/<!-- -->/g, "");
const noop = () => {};

describe("D3 — empty sections collapse to an add-chip", () => {
  it("2. an empty section renders the chip, never a 'no rows yet' box", () => {
    const html = clean(
      renderToString(
        <EquipmentSection visible rows={[]} update={noop} addRow={noop} removeRow={noop} />,
      ),
    );
    expect(html).toContain("data-collapsed-section");
    expect(html).toContain("EQUIPMENT.SYS");
    expect(html).not.toContain("no rows yet");
    expect(html).not.toContain("data-section");
  });

  it("an invisible section renders nothing", () => {
    const html = renderToString(
      <EquipmentSection visible={false} rows={[]} update={noop} addRow={noop} removeRow={noop} />,
    );
    expect(html).toBe("");
  });
});

describe("D3 — sections with content render expanded", () => {
  it("3. an equipment section with a row shows its full box", () => {
    const html = clean(
      renderToString(
        <EquipmentSection
          visible
          rows={[{ name: "Oven" }]}
          update={noop}
          addRow={noop}
          removeRow={noop}
        />,
      ),
    );
    expect(html).toContain("EQUIPMENT.SYS (1)");
    expect(html).toContain("data-section");
    expect(html).not.toContain("data-collapsed-section");
  });

  it("NUTRITION.SYS with rows renders expanded (keeps its own UI)", () => {
    const html = clean(
      renderToString(
        <NutritionSection
          visible
          rows={[{ label: "Protein", amount: "12", unit: "g" }]}
          update={noop}
          addRow={noop}
          removeRow={noop}
          onCalculate={noop}
          lastCalc={null}
          stale={false}
        />,
      ),
    );
    expect(html).toContain("NUTRITION.SYS (1)");
    expect(html).toContain("Calculate from Ingredients");
    expect(html).not.toContain("data-collapsed-section");
  });
});
