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

  it("uses responsive Next image variants with HTML size attributes for local raster images", () => {
    const html = renderToString(<ImageFrame src="/uploads/pizza.webp" alt="pizza" aspect="aspect-[16/10]" />);
    expect(html).toContain("/_next/image?");
    expect(html).toContain("srcSet=");
    expect(html).toContain('width="800"');
    expect(html).toContain('height="500"');
    expect(html).toContain("sizes=\"(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw\"");
  });

  it("keeps external images on the native image path with size attributes and no remote optimizer", () => {
    const html = renderToString(<ImageFrame src="https://images.example.test/pizza.webp" alt="pizza" />);
    expect(html).toContain('src="https://images.example.test/pizza.webp"');
    expect(html).toContain('width="800"');
    expect(html).toContain('height="600"');
    expect(html).not.toContain("/_next/image?");
  });

  it("merges border and radius overrides cleanly when embedded at the top of a card", () => {
    const html = renderToString(
      <ImageFrame src="/img/x.svg" alt="x" className="rounded-none border-0 border-b-2 border-border" />,
    );
    expect(html).toContain("rounded-none");
    expect(html).toContain("border-b-2");
    expect(html).not.toContain("rounded-base");
    expect(html).not.toMatch(/\bborder-2\b/);
  });

  it("sets eager loading and fetchPriority high on local raster images when priority is true", () => {
    const html = renderToString(
      <ImageFrame src="/uploads/hero.webp" alt="hero" aspect="aspect-[4/3]" priority />,
    );
    expect(html).toContain('loading="eager"');
    expect(html).toContain('fetchPriority="high"');
  });

  it("sets eager loading, fetchPriority high, and sync decoding on external priority images", () => {
    const html = renderToString(
      <ImageFrame src="https://images.example.test/hero.webp" alt="hero" priority />,
    );
    expect(html).toContain('loading="eager"');
    expect(html).toContain('fetchPriority="high"');
    expect(html).toContain('decoding="sync"');
  });
});
