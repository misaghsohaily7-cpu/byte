import type { Metadata } from "next";
import { getIngredient, getRecipeBySlug } from "@/data";
import {
  DOUGH_SOURCE_MAP,
  isScalableBakersVariation,
  resolvePizzaDoughs,
  type DoughDbPayload,
} from "@/lib/tools/dough-source";
import { PizzaDoughTool } from "./pizza-dough-client";

/**
 * /tools/pizza-dough — S1: the calculator runs on the GLOBAL resolver.
 * The server page fetches the DB payload (published + approval-gated, ONLY
 * the mapped slugs, the mapped baker's-mode variation) and passes the
 * RESOLVED doughs to the client — presets for unmapped keys, live recipe
 * formulas (flour normalized to 100, ALL rows kept) for mapped ones.
 * Preset-vs-DB drift is structurally impossible: both tools read the same
 * rows through src/lib/tools/dough-source.
 */
export const revalidate = 60;

export const metadata: Metadata = {
  title: "محاسبه‌گر خمیر پیتزا | BYTE Pizza Dough Calculator",
  description:
    "درصد نان‌وای خمیر پیتزا را به گرم تبدیل کنید — ۱۱ فرمول آماده، تبدیل گرم/اونس و رسید چاپی. Convert pizza dough baker's percentages to grams: 11 presets, g/oz conversion, printable receipt.",
  alternates: { canonical: "/tools/pizza-dough" },
  openGraph: {
    title: "محاسبه‌گر خمیر پیتزا | BYTE Pizza Dough Calculator",
    description:
      "درصد نان‌وای خمیر پیتزا به گرم — ۱۱ فرمول آماده و تبدیل گرم/اونس.",
    url: "/tools/pizza-dough",
  },
};

export default async function PizzaDoughPage() {
  const dbPayload: DoughDbPayload = {};

  for (const [presetKey, entry] of Object.entries(DOUGH_SOURCE_MAP)) {
    if (!entry) continue;
    const recipe = await getRecipeBySlug(entry.recipeSlug);
    if (!recipe) continue;
    const variation =
      recipe.variations.find((v) => v.slug === entry.variationSlug) ?? null;
    if (!variation || !isScalableBakersVariation(variation)) continue;

    const rows = await Promise.all(
      variation.formula.items.map(async (item) => {
        const ingredient = await getIngredient(item.ingredient);
        return {
          key: item.ingredient,
          nameFa: ingredient ? ingredient.name_fa : item.ingredient,
          nameEn: ingredient ? ingredient.name_en : item.ingredient,
          pct: item.bakers_pct,
          isFlour: !!item.is_flour,
          isWater: !!item.is_water,
        };
      }),
    );

    dbPayload[presetKey] = {
      recipeSlug: recipe.slug,
      variationNameFa: variation.name_fa,
      variationNameEn: variation.name_en,
      recipeTitleFa: recipe.title_fa,
      recipeTitleEn: recipe.title_en,
      rows,
    };
  }

  return <PizzaDoughTool doughs={resolvePizzaDoughs(dbPayload)} />;
}
