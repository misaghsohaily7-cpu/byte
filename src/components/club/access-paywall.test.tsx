import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: React.ComponentProps<"a">) => (
    <a href={String(href)} {...props}>{children}</a>
  ),
}));

import { AccessPaywall } from "./access-paywall";
import { projectArticleForAccess, projectRecipeForAccess } from "@/lib/recipe-visibility";
import type { Article, RecipeFamily } from "@/data/types";

describe("AccessPaywall and safe locked summaries", () => {
  it("renders summary highlights and ?from= attribution link in Persian and English", () => {
    const htmlFa = renderToString(
      <AccessPaywall
        level="pro"
        isFa
        fromSlug="sourdough/pro-method"
        summary={{ step_count: 8, pro_tip_count: 3, has_pro_notes: true }}
      />,
    );
    expect(htmlFa).toContain("STUDIO");
    expect(htmlFa).toContain('href="/club?from=sourdough%2Fpro-method"');
    expect(htmlFa).toContain("مرحلهٔ اجرایی");
    expect(htmlFa).toContain("نکتهٔ تخصصی");
    expect(htmlFa).toContain("یادداشت حرفه‌ای سرآشپز");

    const htmlEn = renderToString(
      <AccessPaywall
        level="club"
        isFa={false}
        fromSlug="artisan-guide"
        summary={{ paragraph_count: 6, takeaways_count: 4 }}
      />,
    );
    expect(htmlEn).toContain("LAB");
    expect(htmlEn).toContain('href="/club?from=artisan-guide"');
    expect(htmlEn).toContain("6 deep-dive sections");
    expect(htmlEn).toContain("4 key takeaways");
  });

  it("populates locked_summary counts while keeping gated recipe & article text stripped", () => {
    const secretRecipe: RecipeFamily = {
      slug: "club-bread",
      access_level: "club",
      title_fa: "نان کلاب",
      title_en: "Club Bread",
      vertical: "bakery",
      category: "bread",
      difficulty: "medium",
      prep_min: 20,
      cook_min: 30,
      description_fa: "",
      description_en: "",
      story_fa: ["SECRET_STORY_TEXT"],
      story_en: ["SECRET_STORY_EN"],
      image: "",
      tags: [],
      troubleshooting: [{ problem_fa: "مشکل", problem_en: "SECRET_TROUBLESHOOT_TEXT", cause_fa: "", cause_en: "", fix_fa: "", fix_en: "" }],
      variations: [
        {
          id: "v1",
          slug: "classic",
          name_fa: "اصلی",
          name_en: "Classic",
          source: "BYTE",
          fermentation: { type: "room", time_h: 2, temp_c: 24 },
          formula: { target: { pieces: 1, weight_per_piece_g: 500 }, items: [] },
          steps: [
            { text_fa: "گام ۱", text_en: "SECRET_STEP_1" },
            { text_fa: "گام ۲", text_en: "SECRET_STEP_2", is_pro_tip: true },
          ],
          pro_notes: { fa: "یادداشت", en: "SECRET_PRO_NOTE" },
        },
      ],
      related_recipe_ids: [],
      related_article_ids: [],
      related_product_ids: [],
    };

    const guestRecipe = projectRecipeForAccess(secretRecipe, "public");
    const serializedRecipe = JSON.stringify(guestRecipe);
    expect(serializedRecipe).not.toContain("SECRET_STORY");
    expect(serializedRecipe).not.toContain("SECRET_TROUBLESHOOT_TEXT");
    expect(serializedRecipe).not.toContain("SECRET_STEP");
    expect(serializedRecipe).not.toContain("SECRET_PRO_NOTE");
    expect(guestRecipe.locked_summary).toEqual({
      step_count: 2,
      has_pro_notes: true,
      has_troubleshooting: true,
    });
    expect(guestRecipe.variations[0].locked_summary).toEqual({
      step_count: 2,
      pro_tip_count: 1,
      has_pro_notes: true,
    });

    const secretArticle: Article = {
      id: "a1",
      access_level: "club",
      slug: "club-article",
      title_fa: "مقاله",
      title_en: "Article",
      excerpt_fa: "",
      excerpt_en: "",
      body_fa: [{ type: "paragraph", text: "SECRET_BODY_FA" }],
      body_en: [{ type: "paragraph", text: "SECRET_BODY_EN" }],
      cover: "",
      vertical: "bakery",
      tags: [],
      related_recipe_ids: [],
      related_article_ids: [],
      related_product_ids: [],
      takeaways: [{ text_fa: "نکته", text_en: "SECRET_TAKEAWAY" }],
      publish_date: "2026-01-01",
    };

    const guestArticle = projectArticleForAccess(secretArticle, "public");
    const serializedArticle = JSON.stringify(guestArticle);
    expect(serializedArticle).not.toContain("SECRET_BODY");
    expect(serializedArticle).not.toContain("SECRET_TAKEAWAY");
    expect(guestArticle.locked_summary).toEqual({
      paragraph_count: 1,
      takeaways_count: 1,
    });
  });

  it("renders dismissible sticky conversion bar unless showStickyBar is false", () => {
    const htmlWithBar = renderToString(
      <AccessPaywall
        level="club"
        isFa
        fromSlug="neapolitan-pizza"
        summary={{ step_count: 6 }}
      />,
    );
    expect(htmlWithBar).toContain("data-sticky-paywall");
    expect(htmlWithBar).toContain("فعال‌سازی عضویت");
    expect(htmlWithBar).toContain('href="/club?from=neapolitan-pizza"');

    const htmlWithoutBar = renderToString(
      <AccessPaywall
        level="club"
        isFa
        fromSlug="neapolitan-pizza"
        showStickyBar={false}
      />,
    );
    expect(htmlWithoutBar).not.toContain("data-sticky-paywall");
  });
});
