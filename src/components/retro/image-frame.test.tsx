/**
 * image-frame.test.tsx (D1) — the filename sticker is DEV-only (hidden by
 * default), and a placeholder source never renders an <img>.
 */
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ImageFrame } from "./image-frame";

describe("D1 — ImageFrame label opt-in", () => {
  it("hides the filename sticker by default (public)", () => {
    const html = renderToString(<ImageFrame src="/img/x.svg" alt="x" label="NAPOLETANA-PIZZA.SVG" />);
    expect(html).not.toContain("NAPOLETANA-PIZZA.SVG");
    expect(html).toContain("<img");
  });

  it("shows the sticker when showLabel (admin/dev opt-in)", () => {
    const html = renderToString(
      <ImageFrame src="/img/x.svg" alt="x" label="NAPOLETANA-PIZZA.SVG" showLabel />,
    );
    expect(html).toContain("NAPOLETANA-PIZZA.SVG");
  });

  it("renders a neutral panel (no <img> for a placeholder)", () => {
    const html = renderToString(<ImageFrame src="/logo.svg" alt="x" label="X.SVG" />);
    expect(html).not.toContain("<img");
    expect(html).not.toContain("X.SVG");
  });
});
