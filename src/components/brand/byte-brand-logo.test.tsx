import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ByteBrandLogo } from "./byte-brand-logo";

describe("ByteBrandLogo", () => {
  it("renders only the BYTE wordmark and its centered six-color pixel signature", () => {
    const markup = renderToStaticMarkup(<ByteBrandLogo />);

    expect(markup).toContain("BYTE");
    expect(markup).toContain('aria-hidden="true"');
    expect(markup).not.toContain("<svg");
    expect([...markup.matchAll(/data-vertical="/g)]).toHaveLength(6);
    expect(markup.indexOf(">BYTE")).toBeLessThan(markup.indexOf('data-vertical="cooking"'));
    expect(markup).toContain("items-center");
    expect(markup).toContain("self-center");
    expect(markup).not.toContain("self-end");
    expect(markup).not.toContain("translate-y");
    for (const color of ["cooking", "health", "mustard", "brand", "crust", "blue"]) {
      expect(markup).toContain(`data-vertical="${color}"`);
    }
  });
});
