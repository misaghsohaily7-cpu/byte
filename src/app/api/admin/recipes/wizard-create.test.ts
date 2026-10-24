/**
 * wizard-create.test.ts (I5) — the wizard POST creates the recipe + default
 * variation + ingredient rows in one call, attributed to the influencer and
 * queued for approval. Live DB; only the guard + revalidation are mocked.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ userId: "" }));

vi.mock("@/lib/admin-guard", () => ({
  requirePanelOrCreator: async () => ({ ok: true, userId: h.userId, role: "user", isCreator: true, creatorOnly: true }),
}));
vi.mock("@/lib/revalidate-content", () => ({ revalidateContent: () => [] }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

import { db } from "@/lib/db";
import { POST } from "@/app/api/admin/recipes/route";

const EMAIL = "rail-i5-creator@test.byte";
const SLUG = "rail-i5-wizard-recipe";

const req = (body: unknown) =>
  new Request("http://localhost/api/admin/recipes", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

beforeAll(async () => {
  await db.recipe.deleteMany({ where: { slug: SLUG } });
  await db.user.deleteMany({ where: { email: EMAIL } });
  const u = await db.user.create({
    data: { email: EMAIL, name: "Rail I5", role: "user", creatorEnabled: true, instagramHandle: "rail_i5" },
    select: { id: true },
  });
  h.userId = u.id;
});

afterAll(async () => {
  await db.recipe.deleteMany({ where: { slug: SLUG } });
  await db.user.deleteMany({ where: { email: EMAIL } });
});

describe("I5 — wizard recipe create", () => {
  it("23/24/29. creates a pending, influencer-authored recipe with variation + ingredients", async () => {
    const res = await POST(
      req({
        titleFa: "رِیل پنج",
        titleEn: "Rail I5 Wizard Recipe",
        verticalId: "cooking",
        slug: SLUG,
        descriptionFa: "توضیح",
        image: "/logo.svg",
        ingredients: [
          { ingredientId: "flour-sangak", amount: 250, unit: "g" },
          { ingredientId: "water-drinking", amount: 160, unit: "ml" },
        ],
        steps: [
          { text_fa: "خمیر را ورز دهید", text_en: "Knead the dough" },
          { text_fa: "بپزید", text_en: "Bake" },
        ],
      }),
    );
    expect(res.status).toBe(201);
    const body = (await res.json()) as { id: string; slug: string };
    expect(body.slug).toBe(SLUG);

    const recipe = await db.recipe.findUnique({
      where: { id: body.id },
      include: { variations: { include: { items: true } } },
    });
    expect(recipe?.authorId).toBe(h.userId); // 29
    expect(recipe?.approvalStatus).toBe("pending"); // 24
    expect(recipe?.published).toBe(false);
    expect(recipe?.variations).toHaveLength(1);
    const variation = recipe!.variations[0];
    expect(variation.measureMode).toBe("standard");
    expect(variation.steps).toHaveLength(2);
    expect(variation.items).toHaveLength(2);
    // amount + unit survive (no baker's %)
    const flour = variation.items.find((i) => i.ingredientId === "flour-sangak");
    expect(flour?.bakersPct).toBe(250);
    expect(flour?.unit).toBe("g");
    expect(flour?.isFlour).toBe(true);
  });

  it("rejects an invalid wizard payload (missing titles) with 400", async () => {
    const res = await POST(req({ titleFa: "", titleEn: "x", verticalId: "cooking", ingredients: [] }));
    expect(res.status).toBe(400);
  });
});
