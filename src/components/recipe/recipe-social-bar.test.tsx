import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const langState = vi.hoisted(() => ({ isFa: true }));

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: React.ComponentProps<"a">) => (
    <a href={String(href)} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/recipes/barbari-bread/classic",
}));

vi.mock("@/context/language-context", () => ({
  useLanguage: () => ({
    isFa: langState.isFa,
    lang: langState.isFa ? "fa" : "en",
    t: (block: Record<string, string>, key: string) =>
      block[langState.isFa ? `${key}_fa` : `${key}_en`] ?? block[key] ?? key,
  }),
}));

vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

import { RecipeSocialBar } from "./recipe-social-bar";

describe("RecipeSocialBar", () => {
  it("renders Persian cook count, I cooked this button, and 1-5 star rating summary in FA mode", () => {
    langState.isFa = true;
    const html = renderToString(
      <RecipeSocialBar
        recipeSlug="barbari-bread"
        variationSlug="classic"
        titleFa="نان بربری"
        titleEn="Barbari Bread"
        variationFa="کلاسیک"
        variationEn="Classic"
        vertical="bakery"
        initialCookCount={12}
        initialRatingAverage={4.7}
        initialRatingCount={8}
      />,
    ).replace(/<!-- -->/g, "");

    expect(html).toContain("پختمش!");
    expect(html).toContain("۱۲ نفر این دستور را پختند");
    expect(html).toContain("۴.۷");
    expect(html).toContain("(۸ امتیاز)");
    expect(html).toContain("ثبت امتیاز ۱ از ۵");
    expect(html).toContain("ثبت امتیاز ۵ از ۵");
  });

  it("renders English labels and omits zero cook count cleanly", () => {
    langState.isFa = false;
    const html = renderToString(
      <RecipeSocialBar
        recipeSlug="barbari-bread"
        variationSlug="classic"
        titleFa="نان بربری"
        titleEn="Barbari Bread"
        variationFa="کلاسیک"
        variationEn="Classic"
        vertical="bakery"
        initialCookCount={0}
        initialRatingAverage={0}
        initialRatingCount={0}
      />,
    ).replace(/<!-- -->/g, "");

    expect(html).toContain("I cooked this!");
    expect(html).not.toContain("people cooked this");
    expect(html).toContain("Rate this recipe");
    expect(html).toContain("Rate 5 out of 5");
  });
});
