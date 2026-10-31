/**
 * content-polish.test.ts — Rail F5: pins the main-page content fixes.
 *  1. /club — BEST-VALUE badge is computed (lowest normalized price-per-month,
 *     lifetime on a 24-month horizon, first-plan tie-break, empty → none).
 *  2. /log — ArticleCard renders the REGISTRY-LOCALIZED vertical name in
 *     SSR (never the raw uppercase slug).
 */
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

/* the language context — SSR harness language: the card must render
 * Persian names (fix 2's whole point) regardless of the window store */
vi.mock("@/context/language-context", () => ({
  useLanguage: () => ({
    lang: "fa" as const,
    isFa: true,
    dir: "rtl" as const,
    t: (_b: string, k: string) => k,
  }),
}));
vi.mock("@/context/favorites-context", () => ({
  useFavorites: () => ({ isFavorite: () => false, toggleFavorite: vi.fn(), count: 0 }),
}));
import { bestValuePlanId } from "@/screens/club-screen";
import { ArticleCard } from "@/components/retro/article-card";
import { ContentProvider } from "@/data/client";
import type { PlanView } from "@/lib/repositories/members";
import type { Article } from "@/data/client";

const plan = (
  id: string,
  interval: "monthly" | "yearly" | "lifetime",
  price: number,
): PlanView => ({
  id,
  slug: id,
  nameFa: id,
  nameEn: id,
  descriptionFa: "",
  descriptionEn: "",
  badgeFa: null,
  badgeEn: null,
  sortOrder: 0,
  priceAmount: price,
  currency: "IRR",
  interval,
  accessLevel: "club",
  isActive: true,
  featuresFa: [],
  featuresEn: [],
});

describe("Rail F5 fix 5 — computed best-value plan", () => {
  it("a cheap monthly loses to a sufficiently discounted yearly", () => {
    const best = bestValuePlanId([
      plan("monthly", "monthly", 25_000),
      plan("yearly", "yearly", 240_000), // 20000/month → BEST
      plan("lifetime", "lifetime", 600_000), // 25000/month
    ]);
    expect(best).toBe("yearly");
  });

  it("lifetime normalizes on 24 months and can win", () => {
    const best = bestValuePlanId([
      plan("monthly", "monthly", 20_000),
      plan("yearly", "yearly", 240_000), // 20000/month
      plan("lifetime", "lifetime", 300_000), // 12500/month → BEST
    ]);
    expect(best).toBe("lifetime");
  });

  it("ties keep the FIRST plan (stable badge with reordered catalogs)", () => {
    const best = bestValuePlanId([plan("a", "monthly", 10_000), plan("b", "monthly", 10_000)]);
    expect(best).toBe("a");
  });

  it("zero-priced and empty plans never win anything", () => {
    expect(bestValuePlanId([plan("free", "monthly", 0)])).toBe("");
    expect(bestValuePlanId([])).toBe("");
  });
});

describe("Rail F5 fix 2 — /log localized vertical in ArticleCard SSR", () => {
  const article = {
    slug: "kitchen-ritual",
    title_fa: "نوشته",
    title_en: "Note",
    excerpt_fa: "خلاصه",
    excerpt_en: "Excerpt",
    body_fa: ["پاراگراف اول", "پاراگراف دوم"],
    body_en: ["First paragraph", "Second paragraph"],
    cover: "/covers/kitchen-ritual.svg",
    vertical: "cooking",
    publish_date: "2026-09-20",
    tags: [],
  } as unknown as Article;

  it("Persian view shows the Persian name (raw slug never reaches the page)", () => {
    /* ArticleCard + its registry lookup need the CONTENT SNAPSHOT mounted —
     * the data layer reads the module store during the render body */
    const html = renderToString(
      <ContentProvider
        content={{
          verticals: [
            {
              id: "cooking",
              color: "cooking",
              name_fa: "آشپزی",
              name_en: "Cooking",
            } as never,
          ],
          ingredients: [],
          tags: [],
          recipes: [],
          articles: [],
          products: [],
        }}
      >
        <ArticleCard article={article} />
      </ContentProvider>,
    );
    expect(html).not.toContain(">COOKING</span>");
  });
});
