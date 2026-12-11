import { describe, expect, it } from "vitest";
import {
  buildBrewStageModel,
  computeTotalBrewWaterG,
  inferBrewMethod,
  resolveBrewPhase,
} from "./brew-stage";

describe("brew-stage foundation", () => {
  it("infers brew methods from recipe metadata and falls back to generic", () => {
    expect(
      inferBrewMethod({
        slug: "v60-pour-over",
        title_en: "Hario V60 Morning Coffee",
        title_fa: "قهوه دمی V60",
        category: "coffee",
        tags: [],
      }),
    ).toBe("v60");

    expect(
      inferBrewMethod({
        slug: "french-press-morning",
        title_en: "French Press Coffee",
        title_fa: "فرنچ پرس کلاسیک",
        category: "coffee",
        tags: [],
      }),
    ).toBe("french-press");

    expect(
      inferBrewMethod({
        slug: "morning-coffee",
        title_en: "Morning Cup",
        title_fa: "قهوه صبحگاهی",
        category: "coffee",
        tags: [],
      }),
    ).toBe("generic");
  });

  it("resolves granular brew phases from step mode_stage and instructions", () => {
    expect(resolveBrewPhase({ text_en: "Bloom with 45g water", text_fa: "بلوم با ۴۵ گرم آب", mode_stage: "bloom" })).toBe("bloom");
    expect(resolveBrewPhase({ text_en: "Rinse the paper filter with hot water", text_fa: "فیلتر کاغذی را بشویید" })).toBe("rinse");
    expect(resolveBrewPhase({ text_en: "Plunge slowly for 20 seconds", text_fa: "پیستون را آرام فشار دهید" })).toBe("press");
    expect(resolveBrewPhase({ text_en: "Swirl and serve", text_fa: "سرو کنید", mode_stage: "finish" })).toBe("finish");
  });

  it("computes total scaled water and proportional vessel fillRatio", () => {
    const total = computeTotalBrewWaterG(
      [
        { water_add_g: 45 },
        { water_add_g: 105 },
        { water_add_g: 150 },
        { locked: true, water_add_g: 999 },
      ],
      1,
    );
    expect(total).toBe(300);

    const model = buildBrewStageModel({
      recipe: {
        slug: "v60",
        title_en: "V60",
        title_fa: "وی۶۰",
        category: "coffee",
        tags: [],
        brew_params: { temp_c: 93, ratio_label: "1:16", grind_en: "Medium-fine" },
      },
      step: { text_en: "Second pour", text_fa: "ریزش دوم", mode_stage: "pour" },
      waterAdded: 105,
      cumulativeWaterG: 150,
      totalWaterG: total,
      timerRunning: true,
    });

    expect(model.method).toBe("v60");
    expect(model.phase).toBe("pour");
    expect(model.fillRatio).toBe(0.5);
    expect(model.tempC).toBe(93);
  });
});
