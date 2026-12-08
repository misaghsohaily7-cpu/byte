import { describe, expect, it } from "vitest";
import {
  BakingProfileSchema,
  BrewParamsSchema,
  CareBlocksSchema,
  EquipmentRowSchema,
  FaqRowSchema,
  GuidedStepSchema,
  NutritionRowSchema,
  ScheduleRowSchema,
  ServeParamsSchema,
  SubstitutionRowSchema,
  TempGuideRowSchema,
  TakeawayRowSchema,
  TipRowSchema,
  TroubleshootRowSchema,
  mapBrewParams,
  mapServeParams,
  sanitizeGuidedSteps,
  pruneEmptyBlocks,
  pruneEmptyParams,
  pruneEmptyRows,
  sanitizeBakingProfile,
} from "./content-json";

describe("guided-mode editorial data", () => {
  it("validates typed stages, precise timers, Brew pours and legacy timers", () => {
    const parsed = GuidedStepSchema.safeParse({ text_fa: "بلوم", text_en: "Bloom", mode_stage: "bloom", pixel_scene: "knead", duration_seconds: 35, timer_min: 1, water_add_g: 45 });
    expect(parsed.success).toBe(true);
    expect(GuidedStepSchema.safeParse({ text_fa: "x", mode_stage: "unknown" }).success).toBe(false);
    expect(GuidedStepSchema.safeParse({ text_fa: "x", pixel_scene: "unknown_scene" }).success).toBe(false);
    expect(GuidedStepSchema.safeParse({ text_fa: "x", duration_seconds: 86401 }).success).toBe(false);
    expect(GuidedStepSchema.safeParse({ text_fa: "x", water_add_g: -1 }).success).toBe(false);
  });

  it("keeps an optional oven profile bounded and strips unrecognized fields", () => {
    expect(BakingProfileSchema.safeParse({ tempC: 220, timeMin: 35, note: "stone" }).success).toBe(true);
    expect(BakingProfileSchema.safeParse({ tempC: 501 }).success).toBe(false);
    expect(GuidedStepSchema.parse({ text_fa: "x", locked: true })).not.toHaveProperty("locked");
    expect(sanitizeBakingProfile({ tempC: 220, timeMin: 35, note: "stone", private: true }))
      .toEqual({ tempC: 220, timeMin: 35, note: "stone" });
    expect(sanitizeBakingProfile({ tempC: 501 })).toBeUndefined();
  });

  it("maps old and new step rows through the same safe public shape", () => {
    expect(sanitizeGuidedSteps([
      { text_fa: "قدیمی", timer_min: 3 },
      { text_fa: "بلوم", mode_stage: "bloom", duration_seconds: 35, water_add_g: 45, private: "drop" },
      { text_fa: 42, mode_stage: "bake" },
    ])).toEqual([
      { text_fa: "قدیمی", text_en: "", timer_min: 3 },
      { text_fa: "بلوم", text_en: "", mode_stage: "bloom", duration_seconds: 35, water_add_g: 45 },
    ]);
  });
});

describe("FaqRowSchema", () => {
  it("accepts a half-filled row (question in one locale only)", () => {
    const parsed = FaqRowSchema.safeParse({ q_fa: "سوال؟", q_en: "", a_fa: "", a_en: "" });
    expect(parsed.success).toBe(true);
  });

  it("rejects a row with no question in either locale", () => {
    const parsed = FaqRowSchema.safeParse({ q_fa: "", q_en: "", a_fa: "بله", a_en: "yes" });
    expect(parsed.success).toBe(false);
  });

  it("rejects whitespace-only questions (trim-aware)", () => {
    const parsed = FaqRowSchema.safeParse({ q_fa: "   ", q_en: "  ", a_fa: "", a_en: "" });
    expect(parsed.success).toBe(false);
  });

  it("enforces the q cap (500) and the answer cap (4000)", () => {
    expect(FaqRowSchema.safeParse({ q_fa: "x".repeat(501) }).success).toBe(false);
    expect(FaqRowSchema.safeParse({ q_fa: "س؟", a_en: "x".repeat(4001) }).success).toBe(false);
    expect(FaqRowSchema.safeParse({ q_fa: "س؟", a_en: "x".repeat(4000) }).success).toBe(true);
  });
});

describe("ScheduleRowSchema", () => {
  it("accepts a title in one locale; optional desc only when filled", () => {
    expect(ScheduleRowSchema.safeParse({ title_fa: "شب اول" }).success).toBe(true);
    expect(ScheduleRowSchema.safeParse({ title_fa: "", title_en: "Day 2" }).success).toBe(true);
  });

  it("rejects both titles empty; enforces caps (200/2000)", () => {
    expect(ScheduleRowSchema.safeParse({}).success).toBe(false);
    expect(ScheduleRowSchema.safeParse({ title_en: "x".repeat(201) }).success).toBe(false);
    expect(ScheduleRowSchema.safeParse({ title_en: "ok", desc_fa: "x".repeat(2001) }).success).toBe(false);
  });
});

describe("CareBlocksSchema", () => {
  it("accepts sparse blocks; enforces the 2000 cap", () => {
    expect(CareBlocksSchema.safeParse({ storage_fa: "خنک" }).success).toBe(true);
    expect(CareBlocksSchema.safeParse({ freeze_en: "x".repeat(2001) }).success).toBe(false);
  });

  it("all-empty block is schema-valid — pruning handles it", () => {
    const allEmpty = { storage_fa: "", storage_en: null, reheat_fa: undefined };
    expect(CareBlocksSchema.safeParse(allEmpty).success).toBe(true);
    expect(pruneEmptyBlocks(allEmpty)).toBeNull();
  });
});

describe("TakeawayRowSchema / TipRowSchema", () => {
  it("either locale suffices; both empty fails", () => {
    expect(TakeawayRowSchema.safeParse({ text_en: "Key idea" }).success).toBe(true);
    expect(TakeawayRowSchema.safeParse({ text_fa: "", text_en: "" }).success).toBe(false);
    expect(TipRowSchema.safeParse({ text_fa: "نکته" }).success).toBe(true);
    expect(TipRowSchema.safeParse({ text_fa: " ", text_en: "" }).success).toBe(false);
  });

  it("is_pro_tip passes only as boolean; caps enforced (2000)", () => {
    expect(TipRowSchema.safeParse({ text_en: "t", is_pro_tip: true }).success).toBe(true);
    expect(TipRowSchema.safeParse({ text_en: "t", is_pro_tip: "yes" }).success).toBe(false);
    expect(TipRowSchema.safeParse({ text_en: "x".repeat(2001) }).success).toBe(false);
  });
});

describe("NutritionRowSchema", () => {
  it("accepts the stored row; tolerates legacy numeric amount/unit", () => {
    expect(
      NutritionRowSchema.safeParse({ label: "پروتئین", amount: "12", unit: "g" }).success,
    ).toBe(true);
    expect(
      NutritionRowSchema.safeParse({ label: "پروتئین", amount: 12, unit: 5 }).success,
    ).toBe(true);
  });

  it("requires a non-empty label; caps label (120) and amount (40)", () => {
    expect(NutritionRowSchema.safeParse({ label: "", amount: "1", unit: "g" }).success).toBe(false);
    expect(NutritionRowSchema.safeParse({ label: "   ", amount: "1", unit: "g" }).success).toBe(false);
    expect(NutritionRowSchema.safeParse({ label: "x".repeat(121), amount: "1" }).success).toBe(false);
    expect(NutritionRowSchema.safeParse({ label: "ک", amount: "x".repeat(41) }).success).toBe(false);
  });
});

describe("EquipmentRowSchema", () => {
  it("requires a name; caps name (200) and urls (500)", () => {
    expect(EquipmentRowSchema.safeParse({ name: "ترازو" }).success).toBe(true);
    expect(EquipmentRowSchema.safeParse({ name: "" }).success).toBe(false);
    expect(EquipmentRowSchema.safeParse({ name: "x".repeat(201) }).success).toBe(false);
    expect(EquipmentRowSchema.safeParse({ name: "بهل", link: "/shop/banneton" }).success).toBe(true);
    expect(EquipmentRowSchema.safeParse({ name: "بهل", link: "x".repeat(501) }).success).toBe(false);
  });
});

describe("pruneEmptyRows", () => {
  it("drops fully-blank rows and keeps content-bearing ones", () => {
    const rows = [
      { q_fa: "", q_en: "", a_fa: "", a_en: "" },
      { q_fa: "سوال", q_en: "", a_fa: "", a_en: "" },
      { q_fa: "", q_en: "", a_fa: "", a_en: "" },
    ];
    const pruned = pruneEmptyRows(rows);
    expect(pruned).toHaveLength(1);
    expect((pruned[0] as { q_fa: string }).q_fa).toBe("سوال");
  });

  it("keeps rows whose only content is a boolean or number", () => {
    expect(pruneEmptyRows([{ text_en: "", is_pro_tip: true }])).toHaveLength(1);
    expect(pruneEmptyRows([{ label: "", amount: 5, unit: "" }])).toHaveLength(1);
  });

  it("lets non-object rows through (the schema rejects them with an index)", () => {
    expect(pruneEmptyRows(["garbage", null])).toEqual(["garbage", null]);
  });

  it("non-array input → empty array", () => {
    expect(pruneEmptyRows("x")).toEqual([]);
    expect(pruneEmptyRows(null)).toEqual([]);
  });
});

/* ------------------------------------------------------------------ */
/* R1/P3 — vertical-builder registry members                           */
/* ------------------------------------------------------------------ */

describe("TroubleshootRowSchema", () => {
  it("problem in ONE locale is enough; cause/fix optional", () => {
    expect(TroubleshootRowSchema.safeParse({ problem_fa: "خمیر شل است" }).success).toBe(true);
    expect(TroubleshootRowSchema.safeParse({ problem_en: "Dough too slack", fix_fa: "۱۰٪ آرد اضافه کنید" }).success).toBe(true);
  });

  it("no problem in either locale → rejected; caps 200/2000/4000", () => {
    expect(TroubleshootRowSchema.safeParse({ problem_fa: "", problem_en: "  ", cause_fa: "x" }).success).toBe(false);
    expect(TroubleshootRowSchema.safeParse({ problem_fa: "x".repeat(201) }).success).toBe(false);
    expect(TroubleshootRowSchema.safeParse({ problem_fa: "پ", cause_en: "x".repeat(2001) }).success).toBe(false);
    expect(TroubleshootRowSchema.safeParse({ problem_fa: "پ", fix_en: "x".repeat(4001) }).success).toBe(false);
  });
});

describe("TempGuideRowSchema", () => {
  it("stage required in one locale; temp free-form ≤40", () => {
    expect(TempGuideRowSchema.safeParse({ stage_fa: "پخت", temp: "240°C" }).success).toBe(true);
    expect(TempGuideRowSchema.safeParse({ stage_en: "" }).success).toBe(false);
    expect(TempGuideRowSchema.safeParse({ stage_en: "Bake", temp: "x".repeat(41) }).success).toBe(false);
  });
});

describe("SubstitutionRowSchema", () => {
  it("ingredient required; substitute/ratio/note all optional", () => {
    expect(SubstitutionRowSchema.safeParse({ ingredient_fa: "کره" }).success).toBe(true);
    expect(SubstitutionRowSchema.safeParse({ ingredient_fa: "کره", substitute_en: "olive oil", ratio_en: "1:1" }).success).toBe(true);
    expect(SubstitutionRowSchema.safeParse({ ingredient_fa: "", note_fa: "x" }).success).toBe(false);
    expect(SubstitutionRowSchema.safeParse({ ingredient_en: "butter", ratio_fa: "x".repeat(81) }).success).toBe(false);
  });
});

describe("BrewParamsSchema", () => {
  it("all cells optional; numerics bounded (temp 0–200, time 0–600)", () => {
    expect(BrewParamsSchema.safeParse({}).success).toBe(true);
    expect(BrewParamsSchema.safeParse({ temp_c: 93, time_min: 4, ratio_label: "1:16" }).success).toBe(true);
    expect(BrewParamsSchema.safeParse({ temp_c: 201 }).success).toBe(false);
    expect(BrewParamsSchema.safeParse({ time_min: -1 }).success).toBe(false);
    expect(BrewParamsSchema.safeParse({ temp_c: null }).success).toBe(true);
  });

  it("mapper drops nulls/garbage and keeps real values", () => {
    const p = BrewParamsSchema.parse({ temp_c: 96, time_min: null, grind_fa: "", grind_en: " medium ", ratio_label: null });
    expect(mapBrewParams(p)).toEqual({ temp_c: 96, grind_en: "medium" });
  });
});

describe("ServeParamsSchema", () => {
  it("serve_temp is a closed enum when present", () => {
    expect(ServeParamsSchema.safeParse({ serve_temp: "iced", ice: true }).success).toBe(true);
    expect(ServeParamsSchema.safeParse({ serve_temp: "warm" }).success).toBe(false);
    expect(ServeParamsSchema.safeParse({ serve_temp: null }).success).toBe(true);
    expect(ServeParamsSchema.safeParse({ ice: "yes" }).success).toBe(false);
  });

  it("mapper normalizes: trims strings, keeps only ice===true", () => {
    const p = ServeParamsSchema.parse({ glass_fa: " کالینز ", ice: true, serve_temp: "cold", note_en: "" });
    expect(mapServeParams(p)).toEqual({ glass_fa: "کالینز", ice: true, serve_temp: "cold" });
  });
});

describe("pruneEmptyParams", () => {
  it("blank strings/nulls only → null (clear); numbers and TRUE count as content", () => {
    expect(pruneEmptyParams({ temp_c: null, grind_fa: "", grind_en: undefined })).toBeNull();
    expect(pruneEmptyParams({})).toBeNull();
    expect(pruneEmptyParams({ temp_c: 0 })).not.toBeNull();
    expect(pruneEmptyParams({ ice: true })).not.toBeNull();
    expect(pruneEmptyParams({ glass_en: " highball " })).not.toBeNull();
  });

  it("non-objects pass through untouched (schema rejects garbage)", () => {
    expect(pruneEmptyParams("x")).toBe("x");
    expect(pruneEmptyParams(null)).toBeNull();
  });
});
