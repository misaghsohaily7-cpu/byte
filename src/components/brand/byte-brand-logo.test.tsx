import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ByteBrandLogo } from "./byte-brand-logo";

describe("ByteBrandLogo", () => {
  it("renders the official vector logo with six equally sized vertical pixels", () => {
    const markup = renderToStaticMarkup(<ByteBrandLogo />);

    expect(markup).toContain("BYTE");
    expect(markup).toContain('aria-label="BYTE"');
    expect(markup).toContain('data-byte-logo="six-bites"');
    expect(markup).toContain('viewBox="-12 -12 2636 686"');
    expect([...markup.matchAll(/data-vertical="/g)]).toHaveLength(6);
    expect(markup).toContain("items-center");
    expect([...markup.matchAll(/width="65\.5" height="65\.5"/g)]).toHaveLength(6);
    expect(markup).not.toContain("data-byte-logo-animated");
    for (const color of ["cooking", "health", "bakery", "pastry", "coffee", "drinks"]) {
      expect(markup).toContain(`data-vertical="${color}"`);
    }
  });

  it("enables the motion hook only when requested for the header", () => {
    const markup = renderToStaticMarkup(<ByteBrandLogo animated />);
    expect(markup).toContain('data-byte-logo-animated="true"');
    expect(markup).toContain("--pixel-from-x:-180.5px");
    expect(markup).toContain("--pixel-from-y:-181px");
  });
});
