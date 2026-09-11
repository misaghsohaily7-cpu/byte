import { describe, expect, it } from "vitest";
import {
  CareBlocksSchema,
  EquipmentRowSchema,
  FaqRowSchema,
  NutritionRowSchema,
  ScheduleRowSchema,
  TakeawayRowSchema,
  TipRowSchema,
  pruneEmptyBlocks,
  pruneEmptyRows,
} from "./content-json";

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
