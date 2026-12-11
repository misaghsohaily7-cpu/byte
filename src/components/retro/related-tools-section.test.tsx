import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

let mockLang: "fa" | "en" = "fa";

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: React.ComponentProps<"a">) => (
    <a href={String(href)} {...props}>{children}</a>
  ),
}));

vi.mock("@/context/language-context", () => ({
  useLanguage: () => ({
    isFa: mockLang === "fa",
    lang: mockLang,
    t: (block: Record<string, string>, key: string) =>
      block[`${key}_${mockLang}`] ?? block[key] ?? key,
  }),
}));

import { RelatedToolsSection } from "./related-tools-section";

describe("RelatedToolsSection", () => {
  it("renders linked live tools in Persian with /tools/<slug> links", () => {
    mockLang = "fa";
    const html = renderToString(
      <RelatedToolsSection
        toolSlugs={["bread-scaler", "non-existent-tool"]}
        fallbackToolSlugs={["bread-scaler", "pizza-dough"]}
      />,
    );

    expect(html).toContain("ابزارهای مرتبط و پیشنهادی");
    expect(html).toContain('href="/tools/bread-scaler"');
    expect(html).toContain('href="/tools/pizza-dough"');
    expect(html).toContain("مقیاس‌گر نان");
    expect(html).toContain("محاسبه‌گر خمیر پیتزا");
    expect(html).not.toContain("non-existent-tool");
    // Deduplicates bread-scaler across toolSlugs + fallbackToolSlugs
    expect(html.match(/href="\/tools\/bread-scaler"/g)).toHaveLength(1);
  });

  it("renders English labels and View all link when exceeding maxCards", () => {
    mockLang = "en";
    const html = renderToString(
      <RelatedToolsSection
        toolSlugs={["bread-scaler", "pizza-dough", "coffee-ratio"]}
        maxCards={2}
      />,
    );

    expect(html).toContain("Recommended Tools");
    expect(html).toContain("Bread Scaler");
    expect(html).toContain("Pizza Dough Calculator");
    expect(html).not.toContain("Coffee Ratio");
    expect(html).toContain('href="/tools"');
  });

  it("renders nothing when no valid live tool slugs are provided", () => {
    mockLang = "fa";
    const html = renderToString(
      <RelatedToolsSection toolSlugs={[]} fallbackToolSlugs={["unknown-slug"]} />,
    );
    expect(html).toBe("");
  });
});
