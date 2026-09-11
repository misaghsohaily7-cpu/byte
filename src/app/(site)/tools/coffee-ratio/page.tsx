import type { Metadata } from "next";
import { getRecipes } from "@/data";
import { CoffeeRatioTool, type RelatedRecipe } from "./coffee-ratio-client";

/**
 * /tools/coffee-ratio — A.1 coffee ratio calculator. Server shell: bilingual
 * metadata + the related-coffee-recipe rail (published recipes only, via the
 * gated data layer). The calculator itself is pure client math.
 */
export const revalidate = 60;

export const metadata: Metadata = {
  title: "محاسبه‌گر نسبت قهوه | BYTE Coffee Ratio Calculator",
  description:
    "نسبت قهوه به آب را برای V60، فرنچ پرس، اسپرسو، ایروپرس، کلد برو، موکا و ترک حساب کنید — با دما و زمان دم‌آوری. Compute coffee-to-water ratios for V60, French Press, espresso, AeroPress, cold brew, moka and Turkish, with brew temperature and time.",
  alternates: { canonical: "/tools/coffee-ratio" },
  openGraph: {
    title: "محاسبه‌گر نسبت قهوه | BYTE Coffee Ratio Calculator",
    description: "نسبت قهوه به آب، دما و زمان دم‌آوری برای ۷ روش.",
    url: "/tools/coffee-ratio",
  },
};

export default async function CoffeeRatioPage() {
  const recipes = await getRecipes("coffee");
  const related: RelatedRecipe[] = recipes.slice(0, 3).map((r) => ({
    slug: r.slug,
    title_fa: r.title_fa,
    title_en: r.title_en,
    description_fa: r.description_fa,
    description_en: r.description_en,
    image: r.image,
  }));
  return <CoffeeRatioTool related={related} />;
}
