import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { FacetOption } from "./facet-option";

describe("FacetOption", () => {
  it("renders an accessible, visibly checkable checkbox with count", () => {
    const html = renderToStaticMarkup(
      <FacetOption label="Chicken" checked onChange={vi.fn()} count={3} />,
    );
    expect(html).toContain('type="checkbox"');
    expect(html).toContain("checked=");
    expect(html).toContain("Chicken");
    expect(html).toContain(">3</span>");
  });

  it("supports single-choice radio groups", () => {
    const html = renderToStaticMarkup(
      <FacetOption label="Bakery" type="radio" name="vertical" checked onChange={vi.fn()} />,
    );
    expect(html).toContain('type="radio"');
    expect(html).toContain('name="vertical"');
  });
});
