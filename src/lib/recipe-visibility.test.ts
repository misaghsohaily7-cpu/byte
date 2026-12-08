import { describe, expect, it } from "vitest";
import { LOCKED_STEP_TEXT, projectArticleForAccess, projectRecipeForAccess, projectRecipeForViewer } from "./recipe-visibility";
import type { Article, RecipeFamily } from "@/data/types";
import { catalogSnapshot } from "@/data/catalog-snapshot";
import { createContentReader } from "@/data/content-reader";

const family: RecipeFamily = {
  slug: "soup",
  title_fa: "سوپ",
  title_en: "Soup",
  vertical: "cooking",
  category: "soup",
  difficulty: "easy",
  prep_min: 0,
  cook_min: 0,
  description_fa: "",
  description_en: "",
  story_fa: [],
  story_en: [],
  image: "",
  tags: [],
  variations: [{
    id: "v1", slug: "classic", name_fa: "اصلی", name_en: "Classic",
    formula: { target: { pieces: 1, weight_per_piece_g: 1 }, items: [] },
    fermentation: { time_h: 0, temp_c: 0, type: "room" },
    steps: [
      { text_fa: "رایگان", text_en: "Free step" },
      { text_fa: "مخفی", text_en: "Secret pro tip", is_pro_tip: true, mode_stage: "pour", duration_seconds: 45, water_add_g: 60, image: "/private.jpg" },
    ],
    source: "test",
    pro_notes: { fa: "یادداشت خصوصی", en: "Private notes" },
  }],
  related_recipe_ids: [],
  related_article_ids: [],
  related_product_ids: [],
};

describe("public Club projection", () => {
  it("removes locked step text and pro notes for guests before serialization", () => {
    const guest = projectRecipeForViewer(family, false);
    expect(guest.variations[0].steps[0].text_en).toBe("Free step");
    expect(guest.variations[0].steps[1].text_en).toBe(LOCKED_STEP_TEXT.en);
    expect(guest.variations[0].steps[1].text_fa).toBe(LOCKED_STEP_TEXT.fa);
    expect(guest.variations[0].steps[1].locked).toBe(true);
    expect(JSON.stringify(guest)).not.toContain("Secret pro tip");
    expect(JSON.stringify(guest)).not.toContain("Private notes");
    expect(JSON.stringify(guest)).not.toContain("water_add_g");
    expect(JSON.stringify(guest)).not.toContain("private.jpg");
    expect(guest.variations[0].steps[1]).not.toHaveProperty("mode_stage");
    expect(guest.variations[0].steps[1]).not.toHaveProperty("duration_seconds");
    expect(guest.variations[0].pro_notes_locked).toBe(true);
  });

  it("keeps private text for a viewer authorized by the server", () => {
    const member = projectRecipeForViewer(family, true);
    expect(member.variations[0].steps[1].text_en).toBe("Secret pro tip");
    expect(member.variations[0].pro_notes?.en).toBe("Private notes");
  });

  it("also locks notes known to exist in the database but omitted from a public map", () => {
    const mapped = { ...family, variations: [{ ...family.variations[0], pro_notes: undefined }] };
    const guest = projectRecipeForViewer(mapped, false, [true]);
    expect(guest.variations[0].pro_notes).toBeUndefined();
    expect(guest.variations[0].pro_notes_locked).toBe(true);
  });

  it("unlocks Club content for Club members while keeping Pro content locked", () => {
    const tiered: RecipeFamily = {
      ...family,
      variations: [
        { ...family.variations[0], access_level: "club" },
        { ...family.variations[0], id: "v2", slug: "pro", access_level: "pro" },
      ],
    };
    const club = projectRecipeForAccess(tiered, "club");
    expect(club.variations[0].content_locked).toBeUndefined();
    expect(club.variations[0].formula.items).toBeDefined();
    expect(club.variations[1].content_locked).toBe(true);
    expect(club.variations[1].formula.items).toEqual([]);
    expect(projectRecipeForAccess(tiered, "pro").variations[1].content_locked).toBeUndefined();
  });

  it("keeps only the article preview for viewers below its content tier", () => {
    const article: Article = {
      id: "a1", access_level: "club", slug: "guide", title_fa: "راهنما", title_en: "Guide",
      excerpt_fa: "خلاصه", excerpt_en: "Summary", body_fa: [{ type: "paragraph", text: "متن خصوصی" }],
      body_en: [{ type: "paragraph", text: "Private body" }], cover: "cover.jpg", vertical: "cooking",
      tags: [], related_recipe_ids: [], related_article_ids: [], related_product_ids: [], publish_date: "2026-01-01",
      takeaways: [{ text_fa: "نکتهٔ خصوصی", text_en: "Private takeaway" }],
    };
    const locked = projectArticleForAccess(article, "public");
    expect(locked.content_locked).toBe(true);
    expect(locked.body_fa).toEqual([]);
    expect(locked.takeaways).toEqual([]);
    expect(JSON.stringify(locked)).not.toContain("Private body");
    expect(JSON.stringify(locked)).not.toContain("Private takeaway");
    expect(projectArticleForAccess(article, "club").body_en).toHaveLength(1);
  });

  it("keeps protected family, variation, and article markers within their tier across the full matrix", () => {
    const tiered: RecipeFamily = {
      ...family,
      access_level: "public",
      story_fa: ["FAMILY_PUBLIC_FA_MARKER"],
      story_en: ["FAMILY_PUBLIC_EN_MARKER"],
      variations: [
        {
          ...family.variations[0],
          id: "public-variation",
          slug: "public-variation",
          access_level: "public",
          steps: [
            { text_fa: "Public step marker", text_en: "Public step marker" },
            { text_fa: "CLUB_STEP_FA_MARKER", text_en: "CLUB_STEP_EN_MARKER", access_level: "club", image: "/club-step-marker.jpg", duration_seconds: 61 },
            { text_fa: "PRO_STEP_FA_MARKER", text_en: "PRO_STEP_EN_MARKER", access_level: "pro", image: "/pro-step-marker.jpg", duration_seconds: 62 },
          ],
          formula: {
            target: { pieces: 1, weight_per_piece_g: 100 },
            items: [{ ingredient: "PUBLIC_INGREDIENT", bakers_pct: 100 }],
          },
          pro_notes: { fa: "CLUB_NOTES_FA_MARKER", en: "CLUB_NOTES_EN_MARKER" },
        },
        {
          ...family.variations[0], id: "club-variation", slug: "club-variation", access_level: "club",
          formula: { target: { pieces: 1, weight_per_piece_g: 100 }, items: [{ ingredient: "CLUB_FORMULA_MARKER", bakers_pct: 100 }] },
          steps: [{ text_fa: "CLUB_VARIATION_STEP_FA_MARKER", text_en: "CLUB_VARIATION_STEP_EN_MARKER" }],
        },
        {
          ...family.variations[0], id: "pro-variation", slug: "pro-variation", access_level: "pro",
          formula: { target: { pieces: 1, weight_per_piece_g: 100 }, items: [{ ingredient: "PRO_FORMULA_MARKER", bakers_pct: 100 }] },
          steps: [{ text_fa: "PRO_VARIATION_STEP_FA_MARKER", text_en: "PRO_VARIATION_STEP_EN_MARKER" }],
        },
      ],
    };
    const article: Article = {
      id: "club-article", access_level: "club", slug: "club-article", title_fa: "پیش‌نمایش", title_en: "Preview",
      excerpt_fa: "پیش‌نمایش امن", excerpt_en: "Safe preview",
      body_fa: [{ type: "paragraph", text: "CLUB_ARTICLE_FA_MARKER" }],
      body_en: [{ type: "paragraph", text: "CLUB_ARTICLE_EN_MARKER" }],
      cover: "/safe-preview.jpg", vertical: "cooking", tags: [], related_recipe_ids: [], related_article_ids: [], related_product_ids: [],
      publish_date: "2026-01-01",
      takeaways: [{ text_fa: "CLUB_TAKEAWAY_FA_MARKER", text_en: "CLUB_TAKEAWAY_EN_MARKER" }],
    };

    const projected = {
      public: { recipe: projectRecipeForAccess(tiered, "public"), article: projectArticleForAccess(article, "public") },
      club: { recipe: projectRecipeForAccess(tiered, "club"), article: projectArticleForAccess(article, "club") },
      pro: { recipe: projectRecipeForAccess(tiered, "pro"), article: projectArticleForAccess(article, "pro") },
    };
    const serialized = Object.fromEntries(Object.entries(projected).map(([level, value]) => [level, JSON.stringify(value)]));

    for (const level of ["public", "club"] as const) {
      for (const marker of [
        "CLUB_STEP_FA_MARKER", "CLUB_STEP_EN_MARKER", "CLUB_NOTES_FA_MARKER", "CLUB_NOTES_EN_MARKER",
        "CLUB_FORMULA_MARKER", "CLUB_VARIATION_STEP_FA_MARKER", "CLUB_VARIATION_STEP_EN_MARKER",
        "PRO_STEP_FA_MARKER", "PRO_STEP_EN_MARKER", "PRO_FORMULA_MARKER", "PRO_VARIATION_STEP_FA_MARKER",
        "PRO_VARIATION_STEP_EN_MARKER", "CLUB_ARTICLE_FA_MARKER", "CLUB_ARTICLE_EN_MARKER", "CLUB_TAKEAWAY_FA_MARKER", "CLUB_TAKEAWAY_EN_MARKER",
      ]) {
        if (marker.startsWith("PRO_")) expect(serialized[level]).not.toContain(marker);
        else if (level === "public") expect(serialized[level]).not.toContain(marker);
      }
    }
    expect(serialized.public).toContain("FAMILY_PUBLIC_FA_MARKER");
    expect(serialized.public).toContain("FAMILY_PUBLIC_EN_MARKER");
    expect(serialized.club).toContain("CLUB_FORMULA_MARKER");
    expect(serialized.club).not.toContain("PRO_FORMULA_MARKER");
    expect(serialized.pro).toContain("CLUB_ARTICLE_FA_MARKER");
    expect(serialized.pro).toContain("PRO_FORMULA_MARKER");
    expect(serialized.public).not.toContain("club-step-marker.jpg");
    expect(serialized.public).not.toContain("pro-step-marker.jpg");
  });

  it("locks all family-level protected fields, not only article bodies and recipe steps", () => {
    const privateFamily: RecipeFamily = {
      ...family,
      access_level: "pro",
      story_fa: ["FAMILY_STORY_FA_MARKER"], story_en: ["FAMILY_STORY_EN_MARKER"],
      nutrition: [{ label: "FAMILY_NUTRITION_MARKER", amount: "123", unit: "kcal" }],
      equipment: [{ name: "FAMILY_EQUIPMENT_MARKER" }],
      tips: [{ text_fa: "FAMILY_TIP_FA_MARKER", text_en: "FAMILY_TIP_EN_MARKER" }],
      why_works_fa: "FAMILY_WHY_FA_MARKER", why_works_en: "FAMILY_WHY_EN_MARKER",
      safety_fa: "FAMILY_SAFETY_FA_MARKER", safety_en: "FAMILY_SAFETY_EN_MARKER",
      faq: [{ q_fa: "FAMILY_FAQ_Q_MARKER", q_en: "Question", a_fa: "FAMILY_FAQ_A_MARKER", a_en: "Answer" }],
      related_recipe_ids: ["PRIVATE_RELATED_MARKER"],
    };
    const publicView = JSON.stringify(projectRecipeForAccess(privateFamily, "public"));
    const clubView = JSON.stringify(projectRecipeForAccess(privateFamily, "club"));
    const proView = JSON.stringify(projectRecipeForAccess(privateFamily, "pro"));
    const clubFamily: RecipeFamily = {
      ...privateFamily,
      access_level: "club",
      story_fa: ["CLUB_FAMILY_STORY_MARKER"],
    };
    const publicClubFamily = JSON.stringify(projectRecipeForAccess(clubFamily, "public"));
    const clubClubFamily = JSON.stringify(projectRecipeForAccess(clubFamily, "club"));
    for (const marker of [
      "FAMILY_STORY_FA_MARKER", "FAMILY_STORY_EN_MARKER", "FAMILY_NUTRITION_MARKER", "FAMILY_EQUIPMENT_MARKER",
      "FAMILY_TIP_FA_MARKER", "FAMILY_TIP_EN_MARKER", "FAMILY_WHY_FA_MARKER", "FAMILY_WHY_EN_MARKER",
      "FAMILY_SAFETY_FA_MARKER", "FAMILY_SAFETY_EN_MARKER", "FAMILY_FAQ_Q_MARKER", "FAMILY_FAQ_A_MARKER", "PRIVATE_RELATED_MARKER",
    ]) expect(publicView).not.toContain(marker);
    for (const marker of [
      "FAMILY_STORY_FA_MARKER", "FAMILY_STORY_EN_MARKER", "FAMILY_NUTRITION_MARKER", "FAMILY_EQUIPMENT_MARKER",
      "FAMILY_TIP_FA_MARKER", "FAMILY_WHY_FA_MARKER", "FAMILY_SAFETY_FA_MARKER", "FAMILY_FAQ_Q_MARKER", "PRIVATE_RELATED_MARKER",
    ]) expect(clubView).not.toContain(marker);
    expect(proView).toContain("FAMILY_STORY_FA_MARKER");
    expect(proView).toContain("FAMILY_NUTRITION_MARKER");
    expect(publicClubFamily).not.toContain("CLUB_FAMILY_STORY_MARKER");
    expect(clubClubFamily).toContain("CLUB_FAMILY_STORY_MARKER");

    const proArticle: Article = {
      id: "pro-article", access_level: "pro", slug: "pro-guide", title_fa: "پیش‌نمایش", title_en: "Preview",
      excerpt_fa: "خلاصه", excerpt_en: "Summary", body_fa: [{ type: "paragraph", text: "PRO_ARTICLE_BODY_MARKER" }],
      body_en: [{ type: "paragraph", text: "PRO_ARTICLE_BODY_MARKER" }], cover: "cover.jpg", vertical: "cooking",
      tags: [], related_recipe_ids: [], related_article_ids: [], related_product_ids: [], publish_date: "2026-01-01",
      takeaways: [{ text_fa: "PRO_ARTICLE_TAKEAWAY_MARKER", text_en: "PRO_ARTICLE_TAKEAWAY_MARKER" }],
    };
    for (const access of ["public", "club"] as const) {
      const view = JSON.stringify(projectArticleForAccess(proArticle, access));
      expect(view).not.toContain("PRO_ARTICLE_BODY_MARKER");
      expect(view).not.toContain("PRO_ARTICLE_TAKEAWAY_MARKER");
    }
    expect(JSON.stringify(projectArticleForAccess(proArticle, "pro"))).toContain("PRO_ARTICLE_BODY_MARKER");
  });

  it("does not make protected text searchable or serialize it in the public catalog payload", () => {
    const recipe = projectRecipeForAccess({
      ...family,
      variations: [{
        ...family.variations[0], access_level: "club",
        steps: [{ text_fa: "CATALOG_CLUB_STEP_MARKER", text_en: "CATALOG_CLUB_STEP_MARKER" }],
        formula: { target: { pieces: 1, weight_per_piece_g: 250 }, items: [{ ingredient: "CATALOG_CLUB_FORMULA_MARKER", bakers_pct: 100 }] },
      }],
    }, "public");
    const article = projectArticleForAccess({
      id: "club-article", access_level: "club", slug: "club-article", title_fa: "پیش‌نمایش", title_en: "Preview",
      excerpt_fa: "خلاصهٔ عمومی", excerpt_en: "Public excerpt", body_fa: [{ type: "paragraph", text: "CATALOG_CLUB_ARTICLE_MARKER" }],
      body_en: [], cover: "/cover.webp", vertical: "cooking", tags: [], related_recipe_ids: [], related_article_ids: [], related_product_ids: [], publish_date: "2026-01-01",
    }, "public");
    const catalog = catalogSnapshot({ verticals: [], ingredients: [], tags: [], recipes: [recipe], articles: [article], products: [], playlists: [] });
    const serialized = JSON.stringify(catalog);
    const reader = createContentReader(catalog);

    for (const marker of ["CATALOG_CLUB_STEP_MARKER", "CATALOG_CLUB_FORMULA_MARKER", "CATALOG_CLUB_ARTICLE_MARKER"]) {
      expect(serialized).not.toContain(marker);
      expect(reader.searchByte(marker)).toEqual([]);
    }
    expect(catalog.articles[0].title_en).toBe("Preview"); // safe, intentional paywall preview remains
  });

  it("strips variation video_url when locked and preserves it when unlocked", () => {
    const withVideo: RecipeFamily = {
      ...family,
      variations: [
        {
          ...family.variations[0],
          access_level: "club",
          video_url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        },
      ],
    };

    const publicView = projectRecipeForAccess(withVideo, "public");
    expect(publicView.variations[0].content_locked).toBe(true);
    expect(publicView.variations[0].video_url).toBeUndefined();

    const clubView = projectRecipeForAccess(withVideo, "club");
    expect(clubView.variations[0].content_locked).toBeUndefined();
    expect(clubView.variations[0].video_url).toBe("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
  });

  it("strips fermentation, ratio_label, and source on locked variations while preserving them when unlocked", () => {
    const withMeta: RecipeFamily = {
      ...family,
      variations: [
        {
          ...family.variations[0],
          access_level: "club",
          fermentation: { time_h: 24, temp_c: 4, type: "cold" },
          ratio_label: "1:16 pour-over",
          source: "Secret Chef Notebook",
        },
      ],
    };

    const publicView = projectRecipeForAccess(withMeta, "public");
    expect(publicView.variations[0].content_locked).toBe(true);
    expect(publicView.variations[0].fermentation).toEqual({ time_h: 0, temp_c: 0, type: "" });
    expect(publicView.variations[0].ratio_label).toBeUndefined();
    expect(publicView.variations[0].source).toBe("");
    expect(JSON.stringify(publicView)).not.toContain("Secret Chef Notebook");
    expect(JSON.stringify(publicView)).not.toContain("1:16 pour-over");

    const clubView = projectRecipeForAccess(withMeta, "club");
    expect(clubView.variations[0].fermentation).toEqual({ time_h: 24, temp_c: 4, type: "cold" });
    expect(clubView.variations[0].ratio_label).toBe("1:16 pour-over");
    expect(clubView.variations[0].source).toBe("Secret Chef Notebook");
  });
});
