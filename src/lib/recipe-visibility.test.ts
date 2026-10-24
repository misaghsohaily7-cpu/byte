import { describe, expect, it } from "vitest";
import { projectArticleForAccess, projectRecipeForAccess, projectRecipeForViewer } from "./recipe-visibility";
import type { Article, RecipeFamily } from "@/data/types";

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
    expect(guest.variations[0].steps[1].text_en).toContain("locked");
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
});
