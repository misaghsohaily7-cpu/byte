import fs from "node:fs";
import path from "node:path";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ cartCount: 0 }));

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
}));

vi.mock("@/context/language-context", () => ({
  useLanguage: () => ({
    lang: "fa" as const,
    isFa: true,
    dir: "rtl" as const,
    t: (_b: unknown, k: string) => k,
  }),
}));

vi.mock("@/context/cart-context", () => ({
  useCart: () => ({
    count: state.cartCount,
    items: [],
    qtyOf: () => 0,
    add: () => undefined,
    setQty: () => undefined,
    remove: () => undefined,
  }),
}));

import { BottomNav } from "./bottom-nav";

describe("Task 4.2 — Mobile-Web & Core Web Vitals", () => {
  it("BottomNav shows localized cart count badge on Shop tab when count > 0 and omits it at zero", () => {
    state.cartCount = 0;
    const emptyHtml = renderToString(<BottomNav />);
    expect(emptyHtml).not.toContain('aria-label="shop (');
    expect(emptyHtml).toContain("fixed inset-x-0 bottom-0");
    expect(emptyHtml).toContain("translate-y-0");
    expect(emptyHtml).toContain('aria-controls="mobile-quick-hub"');

    state.cartCount = 3;
    const filledHtml = renderToString(<BottomNav />);
    expect(filledHtml).toContain('aria-label="shop (3)"');
    expect(filledHtml).toContain(">۳<");
  });

  it("globals.css includes touch-action: manipulation and content-visibility helper", () => {
    const css = fs.readFileSync(path.join(process.cwd(), "src/app/globals.css"), "utf8");
    expect(css).toContain("touch-action: manipulation");
    expect(css).toContain(".cv-auto");
    expect(css).toContain("content-visibility: auto");
  });
});
