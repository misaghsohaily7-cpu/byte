/**
 * health-scope.test.ts — R2b-HF pins.
 *
 * The scope rule as executable contracts: seed wording is idempotent AND
 * drift-guarded against the seed file's literal; the dietary facet can
 * never move a vertical; the health shelf holds only clinical content.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import recipesFixture from "@/data/recipes.json";
import articlesFixture from "@/data/articles.json";
import {
  attachDietaryTag,
  detachDietaryTag,
  HEALTH_SCOPE_WORDING,
  holdsOnlyClinicalHealthContent,
  sanitizeHealthWording,
  type HealthCandidate,
  type TaggedItem,
} from "./health-scope";

const DIETARY_SLUGS = new Set([
  "vegan",
  "vegetarian",
  "gluten-free",
  "dairy-free",
  "low-fodmap",
  "ketogenic",
  "renal-safe",
  "low-glycemic",
]);

describe("seed idempotency — the health upsert writes the same thing twice", () => {
  it("wording object is stable across builds", () => {
    const a = { ...HEALTH_SCOPE_WORDING };
    const b = { ...HEALTH_SCOPE_WORDING };
    expect(a).toEqual(b);
  });
  it("sanitize(sanitize(x)) === sanitize(x) for the legacy wording", () => {
    const once = sanitizeHealthWording({
      taglineFa: "تغذیه آگاهانه و پخت سالم",
      taglineEn: "Mindful nutrition and healthy cooking",
    });
    const twice = sanitizeHealthWording({ subtitleFa: once.fa, subtitleEn: once.en });
    expect(twice).toEqual(once);
    expect(twice).toEqual({
      fa: HEALTH_SCOPE_WORDING.taglineFa,
      en: HEALTH_SCOPE_WORDING.taglineEn,
    });
  });
  it("seed-taxonomy.mjs health literal matches the canonical wording (drift guard)", () => {
    const src = readFileSync(path.join(process.cwd(), "prisma", "seed-taxonomy.mjs"), "utf8");
    const block = /id:\s*"health"[\s\S]*?\},/.exec(src)?.[0] ?? "";
    expect(block).toContain(`taglineFa: "${HEALTH_SCOPE_WORDING.taglineFa}"`);
    expect(block).toContain(`taglineEn: "${HEALTH_SCOPE_WORDING.taglineEn}"`);
    expect(block).toContain(`subtitleFa: "${HEALTH_SCOPE_WORDING.taglineFa}"`);
    expect(block).toContain(`subtitleEn: "${HEALTH_SCOPE_WORDING.taglineEn}"`);
    // the retired general-cooking wording must not survive in the health block
    expect(block).not.toMatch(/Mindful nutrition|پخت سالم/);
  });
});

describe("dietary-on-bakery round-trip — tags move, verticals never do", () => {
  const barbari: TaggedItem = {
    verticalId: "bakery",
    tagSlugs: ["bread", "iranian", "flatbread", "breakfast", "hyd-under-60"],
  };
  it("attach → dietary tag rides on the bakery row; vertical untouched", () => {
    const next = attachDietaryTag(barbari, "gluten-free", DIETARY_SLUGS);
    expect(next.tagSlugs).toContain("gluten-free");
    expect(next.verticalId).toBe("bakery");
    expect(next.verticalId).toBe(barbari.verticalId); // identity preserved
    expect(barbari.tagSlugs).toHaveLength(5); // input never mutated
  });
  it("detach restores the EXACT original tag list (round-trip)", () => {
    const round = detachDietaryTag(attachDietaryTag(barbari, "gluten-free", DIETARY_SLUGS), "gluten-free");
    expect(round).toEqual(barbari);
  });
  it("double attach never duplicates", () => {
    const twice = attachDietaryTag(attachDietaryTag(barbari, "gluten-free", DIETARY_SLUGS), "gluten-free", DIETARY_SLUGS);
    expect(twice.tagSlugs.filter((s) => s === "gluten-free")).toHaveLength(1);
  });
  it("unknown slug is pruned, not minted (G10)", () => {
    expect(attachDietaryTag(barbari, "gluten-freeee", DIETARY_SLUGS)).toBe(barbari);
  });
});

describe("health shelf holds ONLY clinical content (predicate over seed data)", () => {
  type Fixture = { vertical: string; title_fa: string; title_en: string; tags: string[] };
  const fixtures: HealthCandidate[] = [
    ...(recipesFixture as unknown as Fixture[]),
    ...(articlesFixture as unknown as Fixture[]),
  ].map((f) => ({
    verticalId: f.vertical,
    titleFa: f.title_fa,
    titleEn: f.title_en,
    tagSlugs: f.tags,
  }));

  it("seed corpus: zero health rows today, predicate green", () => {
    expect(fixtures.filter((f) => f.verticalId === "health")).toHaveLength(0);
    expect(holdsOnlyClinicalHealthContent(fixtures).ok).toBe(true);
  });
  it("a general recipe sneaking under health IS flagged", () => {
    const sneaky: HealthCandidate[] = [
      { verticalId: "health", titleEn: "Delicious Everyday Cooking Recipe", titleFa: "یک دستور پخت خوشمزه", tagSlugs: ["bread"] },
    ];
    const res = holdsOnlyClinicalHealthContent(sneaky);
    expect(res.ok).toBe(false);
    expect(res.offenders).toHaveLength(1);
  });
  it("clinical titles pass, in either language", () => {
    expect(
      holdsOnlyClinicalHealthContent([
        { verticalId: "health", titleEn: "Low-FODMAP elimination protocol", tagSlugs: [] },
        { verticalId: "health", titleFa: "راهنمای تغذیه بالینی بیماری کلیوی", tagSlugs: [] },
        { verticalId: "health", titleEn: "Guide", tagSlugs: ["renal-safe", "meal-plan"] },
      ]).ok,
    ).toBe(true);
  });
  it("dietary-tagged content in a TRUE vertical is nobody's business", () => {
    expect(
      holdsOnlyClinicalHealthContent([
        { verticalId: "bakery", titleEn: "Gluten-free pizza dough", tagSlugs: ["gluten-free", "pizza"] },
        { verticalId: "cooking", titleEn: "Vegetable stew", tagSlugs: ["vegetarian"] },
      ]).ok,
    ).toBe(true);
  });
});

describe("subtitle sanitizer", () => {
  it("retired general-nutrition wording → canonical clinical", () => {
    expect(
      sanitizeHealthWording({
        subtitleFa: "تغذیه آگاهانه و پخت سالم",
        subtitleEn: "Mindful nutrition and healthy cooking",
      }),
    ).toEqual({ fa: HEALTH_SCOPE_WORDING.taglineFa, en: HEALTH_SCOPE_WORDING.taglineEn });
  });
  it("clinical wording passes through untouched", () => {
    const clinical = {
      subtitleFa: HEALTH_SCOPE_WORDING.taglineFa,
      subtitleEn: HEALTH_SCOPE_WORDING.taglineEn,
    };
    expect(sanitizeHealthWording(clinical)).toEqual({
      fa: HEALTH_SCOPE_WORDING.taglineFa,
      en: HEALTH_SCOPE_WORDING.taglineEn,
    });
  });
  it("empty wording still resolves to the canonical pair", () => {
    expect(sanitizeHealthWording({})).toEqual({
      fa: HEALTH_SCOPE_WORDING.taglineFa,
      en: HEALTH_SCOPE_WORDING.taglineEn,
    });
  });
});
