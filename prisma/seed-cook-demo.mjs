/**
 * seed-cook-demo.mjs — CM1 SEED ENRICHMENT: two REAL published recipes on
 * non-bread verticals so Cook Mode's vertical-agnostic behavior can be
 * validated (standard + ratio modes). Idempotent (upsert by slug).
 *
 * Run: node prisma/seed-cook-demo.mjs
 */
import { PrismaClient } from "@prisma/client";
import { assertDatabaseWriteTarget } from "./db-write-safety.mjs";

assertDatabaseWriteTarget();

const db = new PrismaClient({ log: ["error"] });

const STEP = (fa, en, timer) => ({
  text_fa: fa,
  text_en: en,
  ...(timer ? { timer_min: timer } : {}),
});

const SOUP = {
  slug: "soup-jo",
  verticalId: "cooking",
  titleFa: "سوپ جو",
  titleEn: "Barley Soup",
  descriptionFa: "سوپ جو دوسر و شیر، گرم و سیرکننده برای شب‌های سرد.",
  descriptionEn: "A warm, hearty barley-and-milk soup for cold evenings.",
  storyFa: ["سوپ جو یکی از ساده‌ترین و صمیمی‌ترین غذاهای خانه است."],
  storyEn: ["Barley soup is one of the simplest, homeliest dishes there is."],
  difficulty: "easy",
  prepMin: 10,
  cookMin: 40,
  servings: 4,
  steps: [
    STEP("جو را بشویید و ۱۰ دقیقه خیس کنید.", "Rinse the barley and soak 10 minutes."),
    STEP("آب را بجوشانید و جو را اضافه کنید.", "Bring the water to a boil and add the barley.", 30),
    STEP("پیاز را تفت دهید و به سوپ اضافه کنید.", "Sauté the onion and add it to the soup."),
    STEP("شیر و نمک را اضافه کنید و served کنید.", "Stir in the milk and salt, then serve."),
  ],
  variation: { slug: "classic", nameFa: "کلاسیک", nameEn: "Classic", measureMode: "standard" },
  rows: [
    { ingredientId: "barley", bakersPct: 60, unit: "g" },
    { ingredientId: "water-drinking", bakersPct: 1200, unit: "ml" },
    { ingredientId: "milk-whole-pasteurized", bakersPct: 250, unit: "ml" },
    { ingredientId: "onion", bakersPct: 1, unit: "piece" },
    { ingredientId: "salt-table", bakersPct: 6, unit: "g" },
  ],
};

const COLD_BREW = {
  slug: "cold-brew",
  verticalId: "drinks",
  titleFa: "کلد برو",
  titleEn: "Cold Brew",
  descriptionFa: "قهوه سرد دم‌آورده با نسبت ۱ به ۵ — نرم و بدون تلخی.",
  descriptionEn: "Slow-steeped cold coffee at a 1:5 ratio — smooth, not bitter.",
  storyFa: ["دم سرد، تلخی را می‌گیرد و شیرینی طبیعی قهوه را بیرون می‌کشد."],
  storyEn: ["Cold steeping tames the bitterness and reveals the bean's natural sweetness."],
  difficulty: "easy",
  prepMin: 5,
  cookMin: 0,
  servings: 2,
  steps: [
    STEP("قهوه را درشت آسیاب کنید.", "Grind the coffee coarse."),
    STEP("قهوه و آب را در ظرف بریزید و هم بزنید.", "Combine coffee and water, stir."),
    STEP("۱۲ ساعت در یخچال دم کنید و صاف کنید.", "Steep 12 hours in the fridge, then strain."),
  ],
  variation: { slug: "classic", nameFa: "کلاسیک", nameEn: "Classic", measureMode: "ratio", ratioLabel: "1:5" },
  rows: [
    { ingredientId: "coffee-arabica", bakersPct: 1, unit: "part" },
    { ingredientId: "water-drinking", bakersPct: 5, unit: "part" },
  ],
};

async function upsert(spec) {
  const recipe = await db.recipe.upsert({
    where: { slug: spec.slug },
    create: {
      slug: spec.slug,
      verticalId: spec.verticalId,
      titleFa: spec.titleFa,
      titleEn: spec.titleEn,
      descriptionFa: spec.descriptionFa,
      descriptionEn: spec.descriptionEn,
      storyFa: spec.storyFa,
      storyEn: spec.storyEn,
      image: "",
      difficulty: spec.difficulty,
      prepMin: spec.prepMin,
      cookMin: spec.cookMin,
      servings: spec.servings,
      published: true,
      statusFa: "published",
      statusEn: "published",
      approvalStatus: "approved",
      relatedRecipeIds: [],
      relatedArticleIds: [],
      relatedProductIds: [],
    },
    update: {
      verticalId: spec.verticalId,
      titleFa: spec.titleFa,
      titleEn: spec.titleEn,
      descriptionFa: spec.descriptionFa,
      descriptionEn: spec.descriptionEn,
      storyFa: spec.storyFa,
      storyEn: spec.storyEn,
      servings: spec.servings,
      published: true,
      approvalStatus: "approved",
    },
    select: { id: true, slug: true },
  });

  const v = await db.recipeVariation.upsert({
    where: { recipeId_slug: { recipeId: recipe.id, slug: spec.variation.slug } },
    create: {
      recipeId: recipe.id,
      slug: spec.variation.slug,
      nameFa: spec.variation.nameFa,
      nameEn: spec.variation.nameEn,
      source: "cook-demo",
      targetPieces: 1,
      targetWeightPerPieceG: 250,
      fermentType: "room",
      fermentHours: 0,
      fermentTempC: 22,
      steps: spec.steps,
      published: true,
      statusFa: "published",
      statusEn: "published",
      measureMode: spec.variation.measureMode,
      ratioLabel: spec.variation.ratioLabel ?? null,
    },
    update: {
      steps: spec.steps,
      measureMode: spec.variation.measureMode,
      ratioLabel: spec.variation.ratioLabel ?? null,
      published: true,
    },
    select: { id: true },
  });

  for (const [i, row] of spec.rows.entries()) {
    await db.formulaItem.upsert({
      where: { variationId_ingredientId: { variationId: v.id, ingredientId: row.ingredientId } },
      create: { variationId: v.id, order: i, isFlour: false, isWater: false, ...row },
      update: { order: i, bakersPct: row.bakersPct, unit: row.unit },
    });
  }
  console.log(`seeded ${spec.slug} (${spec.variation.measureMode})`);
}

await upsert(SOUP);
await upsert(COLD_BREW);
const pub = await db.recipe.findMany({ where: { published: true, approvalStatus: "approved" }, select: { slug: true } });
console.log("public recipes:", pub.map((r) => r.slug).join(", "));
await db.$disconnect();
