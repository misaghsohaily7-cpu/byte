/**
 * apply-usda-nutrition.mjs — ONT3b: fill NULL nutrition from the staged
 * USDA candidates (idempotent; NULL rows only; no new ingredients).
 *
 * INPUT  prisma/data/ingredient-import-candidates.json (ONT3a's stage — the
 *        queue is a file, not a DB table, so nothing is applied unreviewed)
 * RULE   for every Ingredient whose caloriesPer100g IS NULL:
 *          1. owner OVERRIDES win (the USDA matches for water/sea-salt were
 *             provably wrong — 19 kcal "water", 81 g-fat "sea salt")
 *          2. an exact candidate, or an explicitly curator-reviewed close
 *             candidate, applies its nutrientsPer100 (nulls preserved — G1)
 *          3. unreviewed close/none candidates stay NULL for human review
 * WRITE  only those touched rows get the panel + provenance
 *          nutritionSource: source-specific FDC label (candidate) | "manual" (override)
 *          nutritionUpdatedAt: now
 * PROOF  the script counts rows before/after and asserts no row was created
 *        and no already-filled row was touched (the ~240 seeded panels are
 *        never overwritten — the WHERE is `caloriesPer100g IS NULL`).
 *
 * CLI: node prisma/apply-usda-nutrition.mjs [--candidates PATH] [--dry-run]
 */
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

/** panel key → Ingredient column */
const PANEL_MAP = {
  kcal: "caloriesPer100g",
  protein: "proteinPer100g",
  carbs: "carbsPer100g",
  fat: "fatPer100g",
  fiber: "fiberPer100g",
};

/** provenance labels (the schema comment documents the vocabulary) */
export const NUTRITION_SOURCE_USDA = "usda-sr-legacy";
export const NUTRITION_SOURCE_FDC_FOUNDATION = "usda-foundation";
export const NUTRITION_SOURCE_MANUAL = "manual";

/**
 * Owner rulings — these USDA matches are provably wrong (water matched a
 * 19 kcal food; sea-salt matched an 81 g-fat food). Explicit zeros are the
 * honest value for a non-nutritive ingredient (G1: a source 0 is data).
 */
export const OVERRIDES = {
  water: { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 },
  "sea-salt": { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 },
};

/** map a source panel {kcal,protein,carbs,fat,fiber} → the DB columns.
 *  Non-numbers stay null — an absent nutrient is unknown, never 0 (G1). */
export function panelOf(nutrients) {
  const out = {};
  for (const [key, col] of Object.entries(PANEL_MAP)) {
    const v = nutrients?.[key];
    out[col] = typeof v === "number" && Number.isFinite(v) ? v : null;
  }
  return out;
}

/**
 * The one decision function (pure; pinned in tests):
 * override → exact or curator-reviewed candidate → manual review.
 */
export function resolveApplication(ingredient, candidate) {
  const slug = ingredient?.id;
  if (OVERRIDES[slug]) {
    return {
      apply: true,
      source: NUTRITION_SOURCE_MANUAL,
      panel: panelOf(OVERRIDES[slug]),
      reason: "owner override (USDA match provably wrong)",
    };
  }
  const curatorApprovedClose = candidate?.matchQuality === "close" && candidate.reviewed === true;
  if (candidate && (candidate.matchQuality === "exact" || curatorApprovedClose)) {
    const source = candidate.dataType === "Foundation"
      ? NUTRITION_SOURCE_FDC_FOUNDATION
      : candidate.dataType === "Experimental"
        ? "usda-experimental"
        : NUTRITION_SOURCE_USDA;
    return {
      apply: true,
      source,
      panel: panelOf(candidate.nutrientsPer100),
      reason: `${candidate.reviewed ? "curator-reviewed" : "exact"} FDC match (${candidate.dataType ?? "USDA"}; ${candidate.fdcId})`,
    };
  }
  return {
    apply: false,
    source: null,
    panel: null,
    reason: !candidate
      ? "no candidate staged"
      : `matchQuality=${candidate.matchQuality} (needs a human map)`,
  };
}

function loadEnv(file = ".env") {
  const env = {};
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const eq = t.indexOf("=");
    if (eq < 0) continue;
    let v = t.slice(eq + 1).trim();
    if (v.length > 1 && ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'")))) {
      v = v.slice(1, -1);
    }
    env[t.slice(0, eq).trim()] = v;
  }
  return env;
}

function argValue(args, flag, fallback) {
  const i = args.indexOf(flag);
  return i >= 0 && i + 1 < args.length ? args[i + 1] : fallback;
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const candidatesPath = argValue(args, "--candidates", "prisma/data/ingredient-import-candidates.json");

  const env = loadEnv();
  if (process.env.DATABASE_URL?.trim()) env.DATABASE_URL = process.env.DATABASE_URL.trim();
  if (process.env.USDA_FDC_KEY?.trim()) env.USDA_FDC_KEY = process.env.USDA_FDC_KEY.trim();
  if (!env.DATABASE_URL) {
    console.error("FATAL: no DATABASE_URL in .env");
    process.exit(1);
  }

  const staged = JSON.parse(readFileSync(path.join(process.cwd(), candidatesPath), "utf8"));
  const bySlug = new Map((staged.candidates ?? []).map((c) => [c.slug, c]));

  const db = new PrismaClient({ datasources: { db: { url: env.DATABASE_URL } } });
  try {
    const totalBefore = await db.ingredient.count();
    const nullRows = await db.ingredient.findMany({
      where: { caloriesPer100g: null },
      select: { id: true, nameEn: true },
      orderBy: { id: "asc" },
    });

    const applied = [];
    const overridden = [];
    const manualReview = [];
    for (const row of nullRows) {
      const decision = resolveApplication(row, bySlug.get(row.id));
      if (!decision.apply) {
        manualReview.push({ slug: row.id, reason: decision.reason });
        console.log(`SKIP   ${row.id} — ${decision.reason}`);
        continue;
      }
      const data = {
        ...decision.panel,
        nutritionSource: decision.source,
        nutritionUpdatedAt: new Date(),
      };
      if (!dryRun) {
        await db.ingredient.update({ where: { id: row.id }, data });
      }
      const list = decision.source === NUTRITION_SOURCE_MANUAL ? overridden : applied;
      list.push({ slug: row.id, ...decision.panel, reason: decision.reason });
      console.log(
        `${dryRun ? "DRY " : "APPLY"} ${row.id.padEnd(20)} ${decision.source.padEnd(15)} ${decision.panel.caloriesPer100g} kcal`,
      );
    }

    // the no-write / no-create proofs
    const totalAfter = await db.ingredient.count();
    if (totalBefore !== totalAfter) {
      throw new Error(`ROW-COUNT GUARD: Ingredient ${totalBefore} → ${totalAfter}`);
    }
    const stillNull = await db.ingredient.count({ where: { caloriesPer100g: null } });
    if (!dryRun && stillNull !== manualReview.length) {
      throw new Error(
        `NULL GUARD: expected ${manualReview.length} remaining NULLs, found ${stillNull}`,
      );
    }

    // provenance ledger — the ONT3b audit trail (who filled what, when)
    if (!dryRun && (applied.length || overridden.length)) {
      writeFileSync(
        path.join(process.cwd(), "prisma/data/ingredient-import-ledger.json"),
        JSON.stringify(
          {
            appliedAt: new Date().toISOString(),
            source: "usda-fooddata-central",
            license: "public-domain",
            applied,
            overridden,
            manualReview,
          },
          null,
          2,
        ) + "\n",
        "utf8",
      );
    }

    console.log(`--- ONT3b apply summary ${dryRun ? "(DRY RUN — no writes) " : ""}---`);
    console.log(`registry total: ${totalBefore} (unchanged: ${totalAfter}) — no rows created`);
    console.log(`NULL-nutrition rows found: ${nullRows.length}`);
    console.log(`applied from USDA candidates: ${applied.length}`);
    console.log(`applied from owner overrides: ${overridden.length}`);
    console.log(`left NULL for manual review: ${manualReview.length}`);
    console.log(`remaining NULL calories: ${dryRun ? "(skipped — dry run)" : stillNull}`);
    if (manualReview.length) {
      console.log(`manual-review queue: ${manualReview.map((m) => m.slug).join(", ")}`);
    }
  } finally {
    await db.$disconnect();
  }
}

const isMainModule = pathToFileURL(process.argv[1]).href === import.meta.url;
if (isMainModule) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
