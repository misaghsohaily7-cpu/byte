import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { VerticalPixelMark } from "./vertical-pixel-mark";

describe("VerticalPixelMark", () => {
  it("renders one compact 3-by-2 mark with all six BYTE vertical colors", () => {
    const markup = renderToStaticMarkup(<VerticalPixelMark />);
    const verticalColors = [...markup.matchAll(/data-vertical="([^"]+)"/g)].map((match) => match[1]);

    expect(verticalColors).toEqual(["cooking", "health", "mustard", "brand", "crust", "blue"]);
    expect(markup).toContain("grid-cols-3 grid-rows-2");
    expect(markup).toContain('aria-hidden="true"');
  });

  it("supports the compact size used beside the BYTE wordmark", () => {
    const markup = renderToStaticMarkup(<VerticalPixelMark size="tiny" />);
    expect(markup).toContain("size-1");
    expect([...markup.matchAll(/data-vertical="/g)]).toHaveLength(6);
  });
});
