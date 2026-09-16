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

const env = readFileSync(new URL("../.env", import.meta.url), "utf8");
const url = (env.match(/DATABASE_URL\s*=\s*"?([^"\r\n]+)"?/) || [])[1];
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
    ["crustacean", "سرطان‌داران", "Crustacean"],
    ["egg", "تخم‌مرغ", "Egg"],
    ["fish", "ماهی", "Fish"],
    ["peanut", "بادام زمینی", "Peanut"],
    ["soy", "سویا", "Soy"],
    ["milk", "شیر", "Milk"],
    ["tree-nut", "آجیل درختی", "Tree Nut"],
    ["celery", "کرفس", "Celery"],
    ["mustard", "خردل", "Mustard"],
    ["sesame", "کنجد", "Sesame"],
    ["sulfite", "سولفیت", "Sulfite"],
    ["lupin", "ترمس", "Lupin"],
    ["mollusk", "نرم‌تنان", "Mollusk"],
  ],
  heritage: [
    ["neapolitan", "ناپولی", "Neapolitan"],
    ["italian", "ایتالیایی", "Italian"],
    ["iranian", "ایرانی", "Iranian"],
    ["levantine", "شامی", "Levantine"],
    ["mexican", "مکزیکی", "Mexican"],
    ["japanese", "ژاپنی", "Japanese"],
    ["french", "فرانسوی", "French"],
  ],
  occasion: [
    ["weeknight", "شام شب معمولی", "Weeknight"],
    ["banquet", "مهمانی", "Banquet"],
    ["breakfast", "صبحانه", "Breakfast"],
    ["picnic", "پیک‌نیک", "Picnic"],
    ["post-workout", "بعد از تمرین", "Post-Workout"],
  ],
};

/* 2 — densities for common liquids (g/ml); absent rows are skipped ---- */
const DENSITY = {
  water: 1.0,
  milk: 1.03,
  "olive-oil": 0.92,
  honey: 1.42,
};

/* 3 — EU-14 allergen tags on obvious ingredients ---------------------- */
const ALLERGENS = {
  "farina-00": ["gluten"],
  "bread-flour": ["gluten"],
  "whole-wheat-flour": ["gluten"],
  milk: ["milk"],
  egg: ["egg"],
};

/* 4 — ingredient → vertical associations (human logic, existing rows) -- */
const VERTICALS = {
  "farina-00": ["bakery", "pastry"],
  "bread-flour": ["bakery", "pastry"],
  "whole-wheat-flour": ["bakery", "pastry"],
  "dry-yeast": ["bakery", "pastry"],
  "fresh-yeast": ["bakery", "pastry"],
  "diastatic-malt": ["bakery", "pastry"],
  "sea-salt": ["bakery", "cooking", "health"],
  sugar: ["bakery", "pastry", "cooking"],
  "olive-oil": ["bakery", "cooking", "health"],
  water: ["bakery", "pastry", "cooking", "health", "coffee", "drinks"],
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
const BAKER_DEFAULTS = { bakery: "FLOURS", pastry: "FLOURS", cooking: "BASE", health: "GRAINS", coffee: "BASE", drinks: "BASE" };
const DEFAULT_GROUPS = {
  "farina-00": { ...BAKER_DEFAULTS },
  "bread-flour": { ...BAKER_DEFAULTS },
  "whole-wheat-flour": { ...BAKER_DEFAULTS },
  water: { bakery: "LIQUIDS", pastry: "LIQUIDS", cooking: "LIQUID", health: "FLUIDS", coffee: "WATER", drinks: "BASE" },
  "dry-yeast": { bakery: "LEAVENING" },
  "fresh-yeast": { bakery: "LEAVENING" },
  "sea-salt": { bakery: "SALT", pastry: "FLAVORINGS", cooking: "SEASONING", health: "OTHER" },
  "olive-oil": { bakery: "FATS", pastry: "FATS", cooking: "FAT", health: "FATS" },
  sugar: { bakery: "SWEETENERS", pastry: "SUGARS", cooking: "SEASONING", health: "SWEETENERS" },
  "diastatic-malt": { bakery: "ADD-INS", pastry: "FLAVORINGS" },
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
      data.tags = { set: tagRows.map((t) => ({ id: t.id })) };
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
