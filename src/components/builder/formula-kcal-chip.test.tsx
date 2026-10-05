/**
 * formula-kcal-chip.test.tsx — Rail EER: SSR contract for the live kcal chip.
 */
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { FormulaKcalChip } from "./formula-kcal-chip";

/** React SSR splits dynamic/text children with <!-- --> comments. */
const text = (html: string) => html.replace(/<!-- -->/g, "");

describe("Rail EER — FormulaKcalChip (SSR)", () => {
  it("9. renders the kcal value when present", () => {
    const html = text(renderToString(<FormulaKcalChip kcal={1234} coverage={{ covered: 3, total: 3 }} />));
    expect(html).toContain("1,234 kcal");
  });

  it("10. renders “—” when kcal is null (G1: no fabricated 0)", () => {
    const html = renderToString(<FormulaKcalChip kcal={null} coverage={{ covered: 0, total: 2 }} />);
    expect(html).toContain("kcal: —");
    expect(html).not.toContain(">0 ");
  });

  it("11. shows the coverage fraction when partial", () => {
    const html = text(renderToString(<FormulaKcalChip kcal={500} coverage={{ covered: 2, total: 5 }} />));
    expect(html).toContain("(2/5)");
    expect(html).toContain("2 of 5 rows have calorie data");
  });

  it("12. hides the coverage fraction when complete", () => {
    const html = text(renderToString(<FormulaKcalChip kcal={500} coverage={{ covered: 4, total: 4 }} />));
    expect(html).not.toContain("(4/4)");
    expect(html).toContain("4/4 rows with calorie data");
  });
});
