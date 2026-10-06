/**
 * ingredient-usage.test.ts — Rail E7: the impact drill-down query.
 *
 * The Prisma client is stubbed so these run without a live DB — the point is
 * the CONTRACT: one query, one row per recipe, distinct-variation counting,
 * draft visibility, updatedAt DESC ordering, and a single call even at 100
 * referencing recipes (no N+1).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const { findMany } = vi.hoisted(() => ({ findMany: vi.fn() }));

vi.mock("@/lib/db", () => ({ db: { formulaItem: { findMany } } }));
vi.mock("@/lib/revalidate-content", () => ({ revalidateContent: () => [] }));

import {
  aggregateIngredientUsage,
  getIngredientUsage,
  type IngredientUsageRow,
} from "./taxonomy";

type Over = {
  variationId: string;
  id: string;
  slug?: string;
  titleFa?: string;
  titleEn?: string;
  published?: boolean;
  updatedAt?: Date;
  vertical?: string;
  color?: string;
};

const row = (o: Over): IngredientUsageRow => ({
  variationId: o.variationId,
  variation: {
    recipe: {
      id: o.id,
      slug: o.slug ?? o.id,
      titleFa: o.titleFa ?? `fa-${o.id}`,
      titleEn: o.titleEn ?? `en-${o.id}`,
      published: o.published ?? true,
      updatedAt: o.updatedAt ?? new Date(0),
      vertical: { id: o.vertical ?? "cooking", color: o.color ?? "cooking" },
    },
  },
});

beforeEach(() => {
  findMany.mockReset();
});

describe("Rail E7 — aggregateIngredientUsage (pure grouping)", () => {
  it("1. returns one entry per recipe, ordered by updatedAt DESC", () => {
    const out = aggregateIngredientUsage([
      row({ id: "older", variationId: "v1", titleFa: "قدیمی", updatedAt: new Date(1000) }),
      row({ id: "newer", variationId: "v2", titleFa: "جدید", updatedAt: new Date(5000) }),
    ]);
    expect(out.map((r) => r.recipeId)).toEqual(["newer", "older"]);
    expect(out[0].recipeTitleFa).toBe("جدید");
  });

  it("2. counts DISTINCT variations (a duplicated formula row never inflates)", () => {
    const out = aggregateIngredientUsage([
      row({ id: "r1", variationId: "v1" }),
      row({ id: "r1", variationId: "v2" }),
      row({ id: "r1", variationId: "v3" }),
      row({ id: "r1", variationId: "v1" }), // duplicate reference
    ]);
    expect(out).toHaveLength(1);
    expect(out[0].variationCount).toBe(3);
  });

  it("3. an unused ingredient yields an empty array", () => {
    expect(aggregateIngredientUsage([])).toEqual([]);
  });

  it("4. drafts are included and flagged isPublished=false", () => {
    const out = aggregateIngredientUsage([
      row({ id: "draft", variationId: "v1", published: false, updatedAt: new Date(9) }),
      row({ id: "live", variationId: "v2", published: true, updatedAt: new Date(1) }),
    ]);
    expect(out.find((r) => r.recipeId === "draft")!.isPublished).toBe(false);
    expect(out.find((r) => r.recipeId === "live")!.isPublished).toBe(true);
  });

  it("5. carries the vertical id + color token for the badge", () => {
    const out = aggregateIngredientUsage([
      row({ id: "r1", variationId: "v1", vertical: "bakery", color: "mustard" }),
    ]);
    expect(out[0].vertical).toBe("bakery");
    expect(out[0].verticalColor).toBe("mustard");
  });
});

describe("Rail E7 — getIngredientUsage (single query, no N+1)", () => {
  it("6. issues exactly ONE findMany and maps its rows", async () => {
    findMany.mockResolvedValue([
      row({ id: "r1", variationId: "v1", titleFa: "نان" }),
      row({ id: "r1", variationId: "v2" }),
      row({ id: "r2", variationId: "v3" }),
    ]);
    const out = await getIngredientUsage("farina-00");
    expect(findMany).toHaveBeenCalledTimes(1);
    expect(findMany.mock.calls[0][0].where).toEqual({ ingredientId: "farina-00" });
    expect(out).toHaveLength(2);
  });

  it("7. 100 referencing recipes → one call, ordered, under 100ms", async () => {
    const rows: IngredientUsageRow[] = [];
    for (let i = 0; i < 100; i++) {
      rows.push(row({ id: `r${i}`, variationId: `v${i}`, updatedAt: new Date(1000 + i) }));
    }
    findMany.mockResolvedValue(rows);
    const start = performance.now();
    const out = await getIngredientUsage("flour");
    const ms = performance.now() - start;
    expect(findMany).toHaveBeenCalledTimes(1);
    expect(out).toHaveLength(100);
    expect(out[0].recipeId).toBe("r99"); // newest first
    expect(ms).toBeLessThan(100);
  });
});
