import type { Metadata } from "next";
import { getIngredient, getRecipes } from "@/data";
import { isScalableBakersVariation } from "@/lib/tools/dough-source";
import { BreadScalerTool, type ScalerRecipePayload } from "./bread-scaler-client";

/**
 * /tools/bread-scaler — A.1 bread scaler. Server shell: bilingual metadata
 * plus every published BAKERY recipe whose FIRST variation is a baker's-mode
 * formula with a flour row (resolved to bilingual ingredient names here, so
 * the client stays pure math). Recipes without a scalable formula are
 * filtered out server-side. S1: the scalability gate is the SHARED resolver
 * helper (src/lib/tools/dough-source) — the same contract the pizza tool
 * resolves through, so the tools can never disagree about what is scalable.
 */
export const revalidate = 60;

export const metadata: Metadata = {
  title: "اسکیلر نان | BYTE Bread Scaler",
  description:
    "هر دستور نان بایت را به تعداد و وزن دلخواه بزرگ یا کوچک کنید — آرد، آب، نمک و مخمر با درصد نان‌وا بازمحاسبه می‌شوند. Scale any BYTE bread recipe to your own loaf count and weight — flour, water, salt and yeast recompute from the baker's percentages.",
  alternates: { canonical: "/tools/bread-scaler" },
  openGraph: {
    title: "اسکیلر نان | BYTE Bread Scaler",
    description: "دستور نان را به تعداد و وزن دلخواه مقیاس کنید.",
    url: "/tools/bread-scaler",
  },
};

export default async function BreadScalerPage() {
  const recipes = await getRecipes("bakery");

  const scalable: ScalerRecipePayload[] = [];
  for (const recipe of recipes) {
    const variation = recipe.variations[0];
    if (!variation) continue;
    // S1 — shared resolver gate: baker's mode + flour row (baker's-mode
    // variations carry no measure_mode; standard/ratio do)
    if (!isScalableBakersVariation(variation)) continue;

    const items = variation.formula.items;

    const rows = await Promise.all(
      items.map(async (item) => {
        const ingredient = await getIngredient(item.ingredient);
        return {
          nameFa: ingredient ? ingredient.name_fa : item.ingredient,
          nameEn: ingredient ? ingredient.name_en : item.ingredient,
          pct: item.bakers_pct,
          isFlour: !!item.is_flour,
          isWater: !!item.is_water,
          unit: item.unit ?? "g",
        };
      }),
    );

    scalable.push({
      slug: recipe.slug,
      titleFa: recipe.title_fa,
      titleEn: recipe.title_en,
      variationNameFa: variation.name_fa,
      variationNameEn: variation.name_en,
      rows,
    });
  }

  return <BreadScalerTool recipes={scalable} />;
}
