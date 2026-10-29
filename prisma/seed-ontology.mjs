/**
 * ONT1 — ONTOLOGY SEED (idempotent, upsert-only — re-running repairs drift).
 *
 * 1. FACET TAG GROUPS (dietary | allergen | heritage | occasion) as tag
 *    groups (the existing scalar `Tag.group` convention — facets are tag
 *    groups, NEVER new tables). Bilingual names per G5. NO recipe/product
 *    rows are touched; existing groups untouched.
 * 2. Density (densityGperMl) for common liquids — only rows that EXIST in
 *    the registry (G10: no free-text, no invented ingredient rows).
 * 3. EU-14 allergen tag → ingredient associations for obvious rows.
 * 4. Ingredient ↔ vertical associations (human logic) via implicit m2m.
 * 5. defaultGroupJson per-vertical builder-group defaults (vocabulary =
 *    vertical-builders INGREDIENT_GROUP_VOCAB — same tokens the prune uses).
 *
 * G9: foodonId / gtin are DELIBERATELY never written here — curated
 * data-entry belongs to the admin form, not the seed.
 *
 * Run: node prisma/seed-ontology.mjs
 */
import { PrismaClient } from "@prisma/client";
import { readFileSync } from "node:fs";
import { resolveDatabaseUrl } from "./seed-env.mjs";
import { assertDatabaseWriteTarget } from "./db-write-safety.mjs";

assertDatabaseWriteTarget();

const env = readFileSync(new URL("../.env", import.meta.url), "utf8");
const url = resolveDatabaseUrl(process.env.DATABASE_URL, env);
if (!url) {
  console.error("FATAL: no DATABASE_URL in .env");
  process.exit(1);
}
const db = new PrismaClient({ datasources: { db: { url } } });

/* 1 — facet axes: group → [{slug, fa, en}] --------------------------- */
const FACET_AXES = {
  dietary: [
    ["vegan", "وگان", "Vegan"],
    ["vegetarian", "گیاه‌خوار", "Vegetarian"],
    ["gluten-free", "بدون گلوتن", "Gluten-Free"],
    ["dairy-free", "بدون لبنیات", "Dairy-Free"],
    ["low-fodmap", "کم FODMAP", "Low-FODMAP"],
    ["ketogenic", "کتوژنیک", "Ketogenic"],
    ["renal-safe", "امنیت کلیوی", "Renal-Safe"],
    ["low-glycemic", "قندخون پایین", "Low-Glycemic"],
  ],
  allergen: [
    // EU-14 declared allergens
    ["gluten", "گلوتن", "Gluten"],
    ["crustacean", "سخت‌پوستان", "Crustacean"],
    ["egg", "تخم‌مرغ", "Egg"],
    ["fish", "ماهی", "Fish"],
    ["peanut", "بادام‌زمینی", "Peanut"],
    ["soy", "سویا", "Soy"],
    ["milk", "شیر", "Milk"],
    ["tree-nut", "مغزهای درختی", "Tree Nut"],
    ["celery", "کرفس", "Celery"],
    ["mustard", "خردل", "Mustard"],
    ["sesame", "کنجد", "Sesame"],
    ["sulfite", "سولفیت‌ها", "Sulfites"],
    ["lupin", "لوپین", "Lupin"],
    ["mollusk", "نرم‌تنان", "Mollusk"],
  ],
  heritage: [
    ["neapolitan", "ناپلی", "Neapolitan"],
    ["italian", "ایتالیایی", "Italian"],
    ["iranian", "ایرانی", "Iranian"],
    ["levantine", "شامی", "Levantine"],
    ["mexican", "مکزیکی", "Mexican"],
    ["japanese", "ژاپنی", "Japanese"],
    ["french", "فرانسوی", "French"],
    ["indian", "هندی", "Indian"],
    ["chinese", "چینی", "Chinese"],
    ["korean", "کره‌ای", "Korean"],
    ["thai", "تایلندی", "Thai"],
    ["turkish", "ترکی", "Turkish"],
    ["greek", "یونانی", "Greek"],
    ["american", "آمریکایی", "American"],
    ["mediterranean", "مدیترانه‌ای", "Mediterranean"],
    ["middle-eastern", "خاورمیانه‌ای", "Middle Eastern"],
    ["spanish", "اسپانیایی", "Spanish"],
  ],
  occasion: [
    ["weeknight", "شام روزهای هفته", "Weeknight"],
    ["banquet", "مهمانی", "Banquet"],
    ["picnic", "پیک‌نیک", "Picnic"],
    ["post-workout", "پس از تمرین", "Post-Workout"],
  ],
};

/* 2 — densities for common liquids (g/ml); absent rows are skipped ---- */
const DENSITY = {
  "water-drinking": 1.0,
  "milk-whole-pasteurized": 1.03,
  "olive-oil-extra-virgin": 0.92,
  honey: 1.42,
};

/* 3 — EU-14 allergen tags on obvious ingredients ---------------------- */
const ALLERGENS = {
  "flour-sangak": ["gluten"],
  "flour-barbari": ["gluten"],
  "flour-taftoon": ["gluten"],
  "flour-pastry-cake": ["gluten"],
  "milk-whole-pasteurized": ["milk"],
  "low-fat-milk": ["milk"],
  "egg-whole-fresh": ["egg"],
};

/* 4 — ingredient → vertical associations (human logic, existing rows) -- */
const VERTICALS = {
  "flour-sangak": ["bakery", "health"],
  "flour-barbari": ["bakery"],
  "flour-taftoon": ["bakery"],
  "flour-pastry-cake": ["bakery", "pastry"],
  "yeast-active-dry": ["bakery", "pastry"],
  "salt-table": ["bakery", "pastry", "cooking", "health"],
  "sugar-white-granulated": ["bakery", "pastry", "cooking", "health", "coffee", "drinks"],
  "olive-oil-extra-virgin": ["bakery", "cooking", "health"],
  "water-drinking": ["bakery", "pastry", "cooking", "health", "coffee", "drinks"],
};

/* 5 — per-vertical default builder group (vocabulary tokens) ---------- */
/* R2b-2 — pastry: 11-group palette (yeasts carry NO pastry group — biological
 *   leaven is not a chemical LEAVENER; salt's pastry role is flavor).
 * R2b-3 — cooking: 10-group KITCHEN palette (pot-to-plate, no dough metrics).
 * R2b-4 — health: 8-group CLINICAL palette (EU food groups — flour is a
 *   GRAIN, water a FLUID; salt has no clinical group → OTHER).
 * R2b-5 — coffee/drinks: the BAR palettes (ratio worlds; NON-ALCOHOLIC —
 *   no ABV token exists to curate). The flours' stale coffee:BASE value is
 *   pruned by the vocabulary (G10) and resolves to OTHER — flour is not a
 *   coffee row; drinks:BASE stays valid (syrup bases, thickeners). */
const DEFAULT_GROUPS = {
  "flour-sangak": { bakery: "FLOURS", health: "GRAINS" },
  "flour-barbari": { bakery: "FLOURS" },
  "flour-taftoon": { bakery: "FLOURS" },
  "flour-pastry-cake": { bakery: "FLOURS", pastry: "FLOURS" },
  "water-drinking": { bakery: "LIQUIDS", pastry: "LIQUIDS", cooking: "LIQUID", health: "FLUIDS", coffee: "WATER", drinks: "BASE" },
  "yeast-active-dry": { bakery: "LEAVENING" },
  "salt-table": { bakery: "SALT", pastry: "FLAVORINGS", cooking: "SEASONING", health: "OTHER" },
  "olive-oil-extra-virgin": { bakery: "FATS", cooking: "FAT", health: "FATS" },
  "sugar-white-granulated": { bakery: "SWEETENERS", pastry: "SUGARS", cooking: "SEASONING", health: "SWEETENERS", coffee: "SWEETENERS", drinks: "SWEETENERS" },
};

const summary = { facetTags: 0, densities: 0, allergenLinks: 0, verticalLinks: 0, groupDefaults: 0, skipped: [] };

async function main() {
  /* 1 — facet tag upserts (create AND update set group — drift repair) */
  for (const [group, tags] of Object.entries(FACET_AXES)) {
    for (const [slug, nameFa, nameEn] of tags) {
      await db.tag.upsert({
        where: { slug },
        create: { slug, nameFa, nameEn, group },
        update: { nameFa, nameEn, group },
      });
      summary.facetTags++;
    }
  }

  /* 2–5 — ingredient-scoped data, only for rows that EXIST ------------- */
  const existing = await db.ingredient.findMany({
    where: { id: { in: [...new Set([...Object.keys(DENSITY), ...Object.keys(ALLERGENS), ...Object.keys(VERTICALS), ...Object.keys(DEFAULT_GROUPS)])] } },
    select: { id: true, tags: { select: { slug: true } }, verticals: { select: { id: true } } },
  });
  const have = new Set(existing.map((r) => r.id));
  for (const wanted of [...Object.keys(DENSITY), ...Object.keys(ALLERGENS), ...Object.keys(VERTICALS), ...Object.keys(DEFAULT_GROUPS)]) {
    if (!have.has(wanted)) summary.skipped.push(wanted);
  }

  for (const row of existing) {
    const data = {};
    if (DENSITY[row.id] !== undefined) {
      data.densityGperMl = DENSITY[row.id];
      summary.densities++;
    }
    if (ALLERGENS[row.id]) {
      const tagRows = await db.tag.findMany({ where: { slug: { in: ALLERGENS[row.id] }, group: "allergen" }, select: { id: true } });
      // Add the canonical allergen link without discarding dietary/technique
      // tags already curated on the ingredient registry row.
      data.tags = { connect: tagRows.map((t) => ({ id: t.id })) };
      summary.allergenLinks += tagRows.length;
    }
    if (VERTICALS[row.id]) {
      const vRows = await db.vertical.findMany({ where: { id: { in: VERTICALS[row.id] } }, select: { id: true } });
      data.verticals = { set: vRows.map((v) => ({ id: v.id })) };
      summary.verticalLinks += vRows.length;
    }
    if (DEFAULT_GROUPS[row.id]) {
      data.defaultGroupJson = DEFAULT_GROUPS[row.id];
      summary.groupDefaults++;
    }
    if (Object.keys(data).length > 0) await db.ingredient.update({ where: { id: row.id }, data });
  }

  console.log("--- ONTOLOGY SEED SUMMARY ---");
  console.log(`facet tags upserted   ${summary.facetTags}`);
  console.log(`densities             ${summary.densities}`);
  console.log(`allergen links        ${summary.allergenLinks}`);
  console.log(`vertical associations ${summary.verticalLinks}`);
  console.log(`default-group maps    ${summary.groupDefaults}`);
  if (summary.skipped.length) console.log(`skipped (not in registry): ${[...new Set(summary.skipped)].join(", ")}`);
}

main()
  .catch((e) => {
    console.error("ONT1 SEED FAILED:", e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
