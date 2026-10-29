/**
 * REG1a/REG1b — REGISTRY SEED (idempotent, upsert by slug — re-running
 * repairs drift, never duplicates).
 *
 * Reads prisma/data/registry-p1.json (53 core ingredients) by default;
 * REG1b loads part 2 through the SAME code path:
 *     node prisma/seed-registry-p1.mjs prisma/data/registry-p2.json
 * One implementation of the rules — the parts cannot drift from each other.
 * Per record, upserts Ingredient by slug and:
 *   - sets nameFa/nameEn/type/unit/densityGperMl
 *   - connects EXISTING Vertical rows by id (the 6 known worlds)
 *   - builds defaultGroupJson from record.groups (vocabulary-gated)
 *   - connects EXISTING Tag rows by slug (reference-only — no minting)
 *   - writes the five per-100g columns from nutritionPer100
 *
 * GUARDS
 *  G10 — groups are pruned against the shared token vocabulary; tags are
 *        connected only when they already exist (seed-ontology/
 *        seed-taxonomy own minting). Unknown slugs are skipped + warned.
 *  G1  — missing nutrition → NULL, never 0 (0 would read as a verified
 *        zero and the clinical surface would propagate it into Σ kcal);
 *        an EXPLICIT source 0 is kept as 0 — an honest zero is data.
 *  DENSITY LAW — a density is ingredient data, never a unit default.
 *        Missing density stays null and cross-dimension conversion is
 *        unavailable until a source-backed value is curated.
 *  MERGE RULE — an exact slug match is an UPDATE; a near-duplicate slug
 *        (olive-oil vs olive-oil-extra-virgin) is a NEW row — the editor
 *        reconciles those later, the seed never decides for them.
 *
 * The pure rules below are EXPORTED and pinned by
 * src/lib/admin/registry-seed.test.ts; VOCAB_MIRROR is drift-guarded
 * against INGREDIENT_GROUP_VOCAB so the seed can never accept a token the
 * builder palettes reject.
 *
 * Run: node prisma/seed-registry-p1.mjs [path/to/registry-part.json]
 */
import { PrismaClient } from "@prisma/client";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import path from "node:path";
import { resolveDatabaseUrl } from "./seed-env.mjs";
import { assertDatabaseWriteTarget } from "./db-write-safety.mjs";

assertDatabaseWriteTarget();

/* the data part is a CLI argument (default = part 1); every part runs the
 * SAME rules below. `process.argv[2]` is only meaningful under main. */
const DEFAULT_DATA = "prisma/data/registry-p1.json";
export const DATA_PATH = path.join(process.cwd(), process.argv[2] ?? DEFAULT_DATA);

/* VOCAB mirror — the seed's validation gate. The canonical source of truth
 * is src/lib/admin/vertical-builders.ts INGREDIENT_GROUP_VOCAB (the ts
 * module the runtime prune uses); this literal exists because the seed is
 * plain mjs and cannot import it. registry-seed.test.ts asserts equality
 * of the two so they can never drift (REG1a + R2b-1 vocabulary = one set).
 * NOTE: bakery's vocabulary intentionally has no OTHER (R2b-1) — a bakery
 * row must classify into a real dough role. */
export const VOCAB_MIRROR = {
  bakery: ["FLOURS", "LIQUIDS", "LEAVENING", "SALT", "FATS", "SWEETENERS", "ADD-INS", "NUTS_SEEDS"],
  pastry: ["FLOURS", "SUGARS", "FATS", "EGGS", "DAIRY", "LIQUIDS", "LEAVENERS", "FLAVORINGS", "FILLINGS", "TOPPINGS", "NUTS_SEEDS", "OTHER"],
  cooking: ["PROTEIN", "VEGETABLES", "BASE", "SAUCE", "LIQUID", "FAT", "SEASONING", "HERBS", "GARNISH", "OTHER"],
  health: ["PROTEIN", "PRODUCE", "GRAINS", "DAIRY", "FATS", "SWEETENERS", "FLUIDS", "DISTILLATES", "OTHER"],
  coffee: ["BEANS", "WATER", "MILK", "SWEETENERS", "SYRUPS", "SPICES", "ICE", "OTHER"],
  drinks: ["BASE", "JUICES", "SYRUPS", "HERBS", "SPICES", "SODA", "ICE", "GARNISH", "DISTILLATES", "OTHER"],
};

/** Keep absent density absent. The unit "ml" does not prove the ingredient
 * has water's density, so the seed must not manufacture a conversion fact. */
export function fixDensity(rec) {
  const d = rec.densityGperMl == null ? null : rec.densityGperMl;
  return { density: d, missing: rec.unit === "ml" && d == null };
}

/** G10 — prune any (vertical → token) the vocabulary rejects. The builder
 *  palettes and the runtime prune share this exact token set, so an
 *  out-of-vocabulary group can never reach the registry. */
export function pruneGroups(rec) {
  const kept = {};
  const pruned = [];
  for (const v of rec.verticals ?? []) {
    const t = rec.groups?.[v];
    if (t == null) continue;
    if ((VOCAB_MIRROR[v] ?? []).includes(t)) kept[v] = t;
    else pruned.push(`${v}=${t}`);
  }
  return { kept, pruned };
}

/** G10 — tags are REFERENCE-ONLY: connect rows that already exist; an
 *  unknown slug is skipped + warned, NEVER minted. The allergen/dietary
 *  split is preserved only for logging (the m2m is slug-keyed). */
export function selectTags(rec, knownSlugs) {
  const want = [...(rec.tags?.allergen ?? []), ...(rec.tags?.dietary ?? [])];
  const connect = [];
  const skipped = [];
  for (const slug of want) {
    (knownSlugs.has(slug) ? connect : skipped).push(slug);
  }
  return { connect, skipped };
}

/** G1 — missing ⇒ null. The clinical Σ reads these directly: a 0 would be
 *  an unverifiable "verified zero", a null is an honest "unknown". */
export function nutritionOf(rec) {
  const n = rec.nutritionPer100 ?? {};
  const values = {
    caloriesPer100g: n.kcal == null ? null : n.kcal,
    proteinPer100g: n.protein == null ? null : n.protein,
    carbsPer100g: n.carbs == null ? null : n.carbs,
    fatPer100g: n.fat == null ? null : n.fat,
    fiberPer100g: n.fiber == null ? null : n.fiber,
  };
  // Provenance is optional so old curated rows keep their existing source
  // when the seed is re-run; audited rows can carry their source and date.
  if (typeof rec.nutritionSource === "string") {
    values.nutritionSource = rec.nutritionSource;
  }
  if (typeof rec.nutritionUpdatedAt === "string") {
    const updatedAt = new Date(rec.nutritionUpdatedAt);
    if (Number.isFinite(updatedAt.getTime())) values.nutritionUpdatedAt = updatedAt;
  }
  return values;
}

const isMainModule = pathToFileURL(process.argv[1]).href === import.meta.url;

/**
 * REG1b.5 — CURATED waterFactors (owner ruling; data-entry, not fabrication).
 *
 * `Ingredient.waterFactor` is a dough-hydration adjustment, not nutrition.
 * It is read only by the bakery formula when a row's bakery group is
 * `LIQUIDS`. The milk factor is rounded from USDA FDC 171265's water value
 * (88.13 g/100 g). All other ingredients keep the neutral 1.0 default unless
 * a source-backed bakery-liquid factor is curated.
 *
 * Earlier factors for low-fat milk, egg, butter, cream, and yogurt were
 * displayed as if generally applicable. They are not part of the bakery
 * LIQUIDS group in this registry, so this pass explicitly resets those stale
 * values to neutral 1.0. This changes no nutrition values or non-bakery math.
 */
export const WATER_FACTORS = {
  "milk-whole-pasteurized": 0.88,
};

export const WATER_FACTOR_NEUTRAL_RESETS = [
  "low-fat-milk",
  "egg-whole-fresh",
  "butter-unsalted",
  "heavy-cream",
  "yogurt",
];

/** the curated factor for a slug, or null when the row keeps the default.
 *  Pure + exported so the test pins the exact six and only the six. */
export function curatedWaterFactor(slug) {
  return Object.prototype.hasOwnProperty.call(WATER_FACTORS, slug)
    ? WATER_FACTORS[slug]
    : null;
}

/**
 * REG1b.5 — the curation PASS (not a per-record side effect).
 *
 * The curated map spans both data parts (milk/egg/butter/heavy-cream are in
 * part 1, low-fat-milk/yogurt in part 2), so tying it to whichever part is
 * being loaded would leave drift unrepaired when only one part is re-run.
 * This pass runs after the record loop and applies every curated factor to
 * whichever curated row EXISTS in the registry — one run repairs the whole
 * curation; a curated slug that is not loaded yet is skipped and logged.
 * Rows outside the map are never touched (an admin-curated factor on any
 * other row survives).
 */
export async function applyWaterFactors(db) {
  const wanted = [
    ...Object.entries(WATER_FACTORS),
    ...WATER_FACTOR_NEUTRAL_RESETS.map((id) => [id, 1.0]),
  ];
  const rows = await db.ingredient.findMany({
    where: { id: { in: wanted.map(([id]) => id) } },
    select: { id: true },
  });
  const have = new Set(rows.map((r) => r.id));

  const applied = [];
  const absent = [];
  for (const [id, value] of wanted) {
    if (!have.has(id)) {
      absent.push(id);
      continue;
    }
    await db.ingredient.update({ where: { id }, data: { waterFactor: value } });
    applied.push(`${id}=${value}`);
  }

  // defense in depth: a silent write failure would leave hydration math on
  // the 1.0 default, so re-read and compare the rows we just wrote
  const check = await db.ingredient.findMany({
    where: { id: { in: applied.map((s) => s.split("=")[0]) } },
    select: { id: true, waterFactor: true },
  });
  const landed = new Map(check.map((r) => [r.id, r.waterFactor]));
  const unapplied = applied.filter((s) => {
    const [id, v] = s.split("=");
    return landed.get(id) !== Number(v);
  });
  if (unapplied.length) {
    throw new Error(`WATER FACTOR NOT APPLIED: ${unapplied.join("; ")}`);
  }

  return { applied, absent };
}

/** the load itself — exported so the harness/tests can drive it against a
 *  scratch DATABASE_URL; pure logging, no process.exit here. */
export async function loadRegistry(db, records) {
  const [verticalRows, tagRows, existing] = await Promise.all([
    db.vertical.findMany({ select: { id: true } }),
    db.tag.findMany({ select: { slug: true } }),
    db.ingredient.findMany({ select: { id: true } }),
  ]);
  const knownVerticals = new Set(verticalRows.map((v) => v.id));
  const knownSlugs = new Set(tagRows.map((t) => t.slug));
  const existingIds = new Set(existing.map((i) => i.id));

  const stats = {
    total: records.length,
    created: 0,
    updated: 0,
    missingDensities: [],
    prunedGroups: [],
    skippedTags: [],
    unknownVerticals: [],
    waterFactors: [],
    waterFactorsAbsent: [],
  };

  for (const rec of records) {
    const slug = rec.slug;
    if (!slug) throw new Error("record without a slug");
    const isMerge = existingIds.has(slug);

    const vIds = (rec.verticals ?? []).filter((v) => {
      const ok = knownVerticals.has(v);
      if (!ok) stats.unknownVerticals.push(`${slug}:${v}`);
      return ok;
    });
    const { kept, pruned } = pruneGroups(rec);
    if (pruned.length) stats.prunedGroups.push(`${slug}: ${pruned.join(", ")}`);
    const { connect, skipped } = selectTags(rec, knownSlugs);
    if (skipped.length) stats.skippedTags.push(`${slug}: ${skipped.join(", ")}`);
    const { density, missing } = fixDensity(rec);
    if (missing) stats.missingDensities.push(slug);

    const payload = {
      nameFa: rec.nameFa,
      nameEn: rec.nameEn,
      type: rec.type,
      unit: rec.unit ?? null,
      densityGperMl: density,
      cupWeightG: rec.cupWeightG ?? null,
      pieceWeightG: rec.pieceWeightG ?? null,
      defaultGroupJson: Object.keys(kept).length ? kept : null,
      ...nutritionOf(rec),
    };

    await db.ingredient.upsert({
      where: { id: slug },
      create: { id: slug, ...payload, verticals: { connect: vIds.map((id) => ({ id })) }, tags: { connect: connect.map((slug2) => ({ slug: slug2 })) } },
      update: { ...payload, verticals: { set: vIds.map((id) => ({ id })) }, tags: { set: connect.map((slug2) => ({ slug: slug2 })) } },
    });
    if (isMerge) stats.updated += 1;
    else stats.created += 1;
    console.log(`${isMerge ? "MERGE" : "NEW  "} ${slug} · ${rec.verticals?.length ?? 0} worlds · ${connect.length} tags${missing ? " · DENSITY NEEDED" : ""}`);
  }

  // REG1b.5 — the curated waterFactor pass (registry-wide, not part-bound)
  const factors = await applyWaterFactors(db);
  stats.waterFactors = factors.applied;
  stats.waterFactorsAbsent = factors.absent;

  return stats;
}

async function main() {
  const env = readFileSync(new URL("../.env", import.meta.url), "utf8");
  const url = resolveDatabaseUrl(process.env.DATABASE_URL, env);
  if (!url) {
    console.error("FATAL: no DATABASE_URL in .env");
    process.exit(1);
  }
  const db = new PrismaClient({ datasources: { db: { url } } });
  try {
    const records = JSON.parse(readFileSync(DATA_PATH, "utf8"));
    const before = await db.ingredient.count();
    const stats = await loadRegistry(db, records);
    const after = await db.ingredient.count();
    const dupes = await db.ingredient.groupBy({
      by: ["id"],
      having: { id: { _count: { gt: 1 } } },
    });
    const dataFile = path.relative(process.cwd(), DATA_PATH).replace(/\\/g, "/");
    console.log(`--- registry seed summary (${dataFile}) ---`);
    console.log(`Ingredient count: ${before} → ${after} (+${after - before})`);
    console.log(`records ${stats.total} · created ${stats.created} · updated (merge) ${stats.updated}`);
    console.log(`ml ingredients needing curated density: ${stats.missingDensities.length}${stats.missingDensities.length ? ` — ${stats.missingDensities.join("; ")}` : " (none)"}`);
    console.log(`pruned groups: ${stats.prunedGroups.length}${stats.prunedGroups.length ? ` — ${stats.prunedGroups.join("; ")}` : " (none)"}`);
    console.log(`skipped tags: ${stats.skippedTags.length}${stats.skippedTags.length ? ` — ${stats.skippedTags.join("; ")}` : " (none — every slug already seeded)"}`);
    console.log(`unknown verticals: ${stats.unknownVerticals.length}${stats.unknownVerticals.length ? ` — ${stats.unknownVerticals.join("; ")}` : " (none)"}`);
    console.log(`curated waterFactors: ${stats.waterFactors.length}${stats.waterFactors.length ? ` — ${stats.waterFactors.join("; ")}` : " (none)"}`);
    if (stats.waterFactorsAbsent.length) {
      console.log(`curated factors skipped (row not loaded in this part): ${stats.waterFactorsAbsent.join("; ")}`);
    }
    console.log(`duplicate slugs: ${dupes.length}`);
    if (dupes.length) process.exitCode = 1;
  } finally {
    await db.$disconnect();
  }
}

if (isMainModule) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
