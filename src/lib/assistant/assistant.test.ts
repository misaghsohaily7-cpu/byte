import { describe, expect, it } from "vitest";
import { DEFAULT_ASSISTANT_CONFIG, assistantConfigSchema, parseAssistantConfig } from "./config";
import {
  consumeAssistantQuota,
  generateAssistantReply,
  isAssistantVisibleForTier,
} from "./engine";
import { DEFAULT_CLUB_EXPERIENCE, clubExperienceSchema, parseClubExperience } from "@/lib/club-experience";
import { CALCULATORS } from "@/lib/tools/calculator-registry";
import type { RecipeFamily } from "@/data/types";

const sampleRecipe: RecipeFamily = {
  id: "r1",
  slug: "classic-pizza",
  title_fa: "پیتزا ناپولیتن کلاسیک",
  title_en: "Classic Neapolitan Pizza",
  vertical: "bakery",
  category: "pizza",
  difficulty: "medium",
  prep_min: 30,
  cook_min: 10,
  description_fa: "خمیر پیتزا با هیدراتاسیون ۶۵ درصد",
  description_en: "Neapolitan dough at 65% hydration",
  story_fa: [],
  story_en: [],
  image: "/img/pizza.webp",
  tags: ["pizza", "dough"],
  variations: [
    {
      id: "v1",
      slug: "classic",
      name_fa: "اصلی",
      name_en: "Classic",
      source: "BYTE",
      fermentation: { type: "cold", time_h: 24, temp_c: 4 },
      formula: { target: { pieces: 4, weight_per_piece_g: 250 }, items: [] },
      steps: [],
    },
  ],
  related_recipe_ids: [],
  related_article_ids: [],
  related_product_ids: [],
};

describe("Assistant & BYTE Club Growth infrastructure", () => {
  it("validates assistant config safely and enforces HTTPS on custom API URL", () => {
    expect(parseAssistantConfig(null)).toEqual(DEFAULT_ASSISTANT_CONFIG);
    const bad = assistantConfigSchema.safeParse({
      ...DEFAULT_ASSISTANT_CONFIG,
      apiBaseUrl: "http://insecure.example.com",
    });
    expect(bad.success).toBe(false);
    const good = assistantConfigSchema.safeParse({
      ...DEFAULT_ASSISTANT_CONFIG,
      provider: "gemini",
      apiBaseUrl: "https://generativelanguage.googleapis.com",
    });
    expect(good.success).toBe(true);
  });

  it("validates club experience config defaults and bounds", () => {
    expect(parseClubExperience(undefined)).toEqual(DEFAULT_CLUB_EXPERIENCE);
    const valid = clubExperienceSchema.safeParse({
      ...DEFAULT_CLUB_EXPERIENCE,
      perks: { ...DEFAULT_CLUB_EXPERIENCE.perks, shopDiscountPct: 10, referralBonusDays: 14 },
    });
    expect(valid.success).toBe(true);
  });

  it("tailors assistant replies by tier: concise + upsell for free, deep without upsell for Pro", async () => {
    const freeRes = await generateAssistantReply({
      message: "هیدراتاسیون خمیر پیتزا چطور تنظیم کنم؟",
      lang: "fa",
      tier: "public",
      config: DEFAULT_ASSISTANT_CONFIG,
      recipes: [sampleRecipe],
      calculators: CALCULATORS,
      forceBuiltin: true,
    });
    expect(freeRes.upsell).not.toBeNull();
    expect(freeRes.upsell?.ctaHref).toBe("/club?from=assistant");
    expect(freeRes.links.length).toBeLessThanOrEqual(1);

    const proRes = await generateAssistantReply({
      message: "هیدراتاسیون خمیر پیتزا چطور تنظیم کنم؟",
      lang: "fa",
      tier: "pro",
      config: DEFAULT_ASSISTANT_CONFIG,
      recipes: [sampleRecipe],
      calculators: CALCULATORS,
      forceBuiltin: true,
    });
    expect(proRes.upsell).toBeNull();
    expect(proRes.reply).toContain("۶۴٪ تا ۶۸٪");
    expect(proRes.links.length).toBeGreaterThanOrEqual(1);
  });

  it("enforces tier daily limits and visibility toggles cleanly", () => {
    const limited = { ...DEFAULT_ASSISTANT_CONFIG, freeDailyLimit: 2 };
    const id = `test-quota-${Date.now()}`;
    expect(consumeAssistantQuota(id, "public", limited).allowed).toBe(true);
    expect(consumeAssistantQuota(id, "public", limited).allowed).toBe(true);
    expect(consumeAssistantQuota(id, "public", limited).allowed).toBe(false);
    expect(consumeAssistantQuota(id, "pro", limited).allowed).toBe(true);
    expect(isAssistantVisibleForTier({ ...limited, showOnFree: false }, "public")).toBe(false);
    expect(isAssistantVisibleForTier({ ...limited, enabled: false }, "pro")).toBe(false);
  });
});
