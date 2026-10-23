/**
 * import-usda.mjs — ONT3a: USDA FoodData Central fetch & STAGE (no DB writes).
 *
 * Reads the live registry's Ingredient rows (nameEn only — read-only), queries
 * the FoodData Central v1 API across Foundation, SR Legacy, and Experimental
 * data for each, extracts
 * the per-100g macronutrient panel, and stages everything to
 * data/ingredient-import-candidates.json for ONT3b (review + approve). The
 * registry DB is NEVER written: the script only reads, and it asserts the
 * Ingredient count is unchanged before/after as a no-write guard.
 *
 * API (https://fdc.nal.usda.gov/api-guide.html — the documented endpoints are
 * /fdc/v1/, and /foods/search is a GET there):
 *   GET /fdc/v1/foods/search?api_key=K&query=Q&dataType=Foundation,SR%20Legacy,Experimental&pageSize=N
 *   GET /fdc/v1/food/{fdcId}?api_key=K
 * The search payload carries FLAT nutrient rows ({nutrientId,value,unitName});
 * the details payload NESTS them ({nutrient:{id,unitName}, amount}).
 * parseNutrients accepts BOTH shapes, so a failed details fetch can fall back
 * to the search payload without changing the parser.
 *
 * FDC reference values are per 100 g — no portion math here,
 * and no invented conversions: a nutrient in a unit we don't handle (e.g.
 * energy in kJ) is staged as null, not guessed (G1).
 *
 * Cache: .cache/usda/<fdcId>.json (details) and .cache/usda/search-<slug>.json
 * (search). --refresh bypasses both; a re-run is network-free. Transient
 * failures (429/5xx/"fetch failed") retry with exponential backoff.
 *
 * CLI: node prisma/import-usda.mjs [--refresh] [--limit N] [--delay MS] [--out PATH]
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { pathToFileURL } from "node:url";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

/* ── the nutrient panel: FDC nutrient id → our per-100g key ─────────── */
export const NUTRIENT_MAP = {
  1008: "kcal", // Energy (kcal)
  1003: "protein", // Protein (g)
  1005: "carbs", // Carbohydrate, by difference (g)
  1004: "fat", // Total lipid (fat) (g)
  1079: "fiber", // Fiber, total dietary (g)
};
const PANEL_KEYS = ["kcal", "protein", "carbs", "fat", "fiber"];
/** unit → grams; energy is kept only in kcal (kJ is NOT converted — G1) */
const UNIT_TO_GRAMS = { G: 1, MG: 1 / 1000 };
const ENERGY_UNIT = "KCAL";
const ENERGY_IDS_IN_PRIORITY = [1008, 2048, 2047]; // Legacy kcal, Atwater specific, Atwater general

/* ── pure rules (exported; pinned by src/lib/importers/usda.test.ts) ── */

/**
 * Extract the per-100g panel from a FoodData Central food payload. Accepts
 * BOTH row shapes (details-nested and search-flat), maps by the canonical
 * nutrient ids, is unit-aware (g / mg→g / kcal), and writes null for anything
 * absent or unconvertible — never 0, never a guess (G1).
 */
export function parseNutrients(foodJson) {
  const out = { kcal: null, protein: null, carbs: null, fat: null, fiber: null };
  const energyById = new Map();
  const rows = foodJson?.foodNutrients ?? [];
  for (const row of rows) {
    const id = row?.nutrient?.id ?? row?.nutrientId;
    const unit = String(row?.nutrient?.unitName ?? row?.unitName ?? "").toUpperCase();
    const raw = row?.amount ?? row?.value; // undefined on proximate header rows
    if (ENERGY_IDS_IN_PRIORITY.includes(id)) {
      energyById.set(
        id,
        typeof raw === "number" && Number.isFinite(raw) && unit === ENERGY_UNIT ? raw : null,
      );
      continue;
    }
    const key = NUTRIENT_MAP[id];
    if (!key) continue; // not one of our five
    if (typeof raw !== "number" || !Number.isFinite(raw)) continue; // absent → null
    out[key] = key === "kcal"
      ? unit === ENERGY_UNIT ? raw : null
      : UNIT_TO_GRAMS[unit] != null
        ? raw * UNIT_TO_GRAMS[unit]
        : null;
  }
  out.kcal = ENERGY_IDS_IN_PRIORITY.map((id) => energyById.get(id)).find((value) => value != null) ?? null;
  return out;
}

/** exact description match beats USDA's own relevance ranking; else the first
 *  hit (the API sorts by closeness); no hits → null */
export function pickBestMatch(foods, query) {
  const list = foods ?? [];
  if (!list.length) return null;
  const q = String(query ?? "").trim().toLowerCase();
  return (
    list.find((f) => String(f?.description ?? "").trim().toLowerCase() === q) ??
    list[0]
  );
}

export function matchQualityOf(foods, query) {
  const list = foods ?? [];
  if (!list.length) return "none";
  const q = String(query ?? "").trim().toLowerCase();
  return list.some((f) => String(f?.description ?? "").trim().toLowerCase() === q)
    ? "exact"
    : "close";
}

/** the details cache path for an fdcId — stable, so a re-run hits the file */
export const cacheFileFor = (fdcId) => `usda-${fdcId}.json`;
export const searchCacheFileFor = (slug) => `search-${slug}.json`;

/* ── env + cache plumbing ───────────────────────────────────────────── */
/** parse env text (KEY=VALUE lines, `#` comments) into a map — pure, so the
 *  quote-stripping is pinnable without touching a real file */
export function parseEnvText(text) {
  const env = {};
  for (const line of String(text).split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const eq = t.indexOf("=");
    if (eq < 0) continue;
    let v = t.slice(eq + 1).trim();
    // strip one pair of surrounding quotes (the seed's regex does the same;
    // Prisma rejects a datasource URL that still carries them)
    if (v.length > 1 && ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'")))) {
      v = v.slice(1, -1);
    }
    env[t.slice(0, eq).trim()] = v;
  }
  return env;
}

export function loadEnv(file = ".env") {
  return parseEnvText(readFileSync(file, "utf8"));
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const BASE = "https://api.nal.usda.gov/fdc/v1";
const CACHE_DIR = path.join(process.cwd(), ".cache", "usda");

function readCache(file) {
  const p = path.join(CACHE_DIR, file);
  return existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : null;
}
function writeCache(file, data) {
  mkdirSync(CACHE_DIR, { recursive: true });
  writeFileSync(path.join(CACHE_DIR, file), JSON.stringify(data), "utf8");
}

/** GET with retry/backoff on 429, 5xx and transport failures */
async function getJson(url, { retries = 3 } = {}) {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(url);
      if (res.status === 429 || res.status >= 500) {
        if (attempt >= retries) throw new Error(`HTTP ${res.status}`);
        await sleep(1000 * 2 ** attempt);
        continue;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
      return await res.json();
    } catch (e) {
      if (attempt >= retries) throw e;
      await sleep(1000 * 2 ** attempt);
    }
  }
}

async function searchFoods(key, query, slug, { refresh }) {
  if (!refresh) {
    const cached = readCache(searchCacheFileFor(slug));
    if (cached) return cached;
  }
  const url = `${BASE}/foods/search?api_key=${encodeURIComponent(
    key,
  )}&query=${encodeURIComponent(query)}&dataType=Foundation%2CSR%20Legacy%2CExperimental&pageSize=5`;
  const json = await getJson(url);
  writeCache(searchCacheFileFor(slug), json);
  return json;
}

async function fetchFood(key, fdcId, { refresh }) {
  if (!refresh) {
    const cached = readCache(cacheFileFor(fdcId));
    if (cached) return cached;
  }
  const json = await getJson(`${BASE}/food/${fdcId}?api_key=${encodeURIComponent(key)}`);
  writeCache(cacheFileFor(fdcId), json);
  return json;
}

/* ── main: fetch + stage (read-only DB) ─────────────────────────────── */

/** read a --flag value without falling back to args[0] when absent */
function argValue(args, flag, fallback) {
  const i = args.indexOf(flag);
  return i >= 0 && i + 1 < args.length ? args[i + 1] : fallback;
}

async function main() {
  const args = process.argv.slice(2);
  const refresh = args.includes("--refresh");
  const limit = Number(argValue(args, "--limit", 0)) || 0;
  const delay = Number(argValue(args, "--delay", 300)) || 300;
  const outPath = argValue(args, "--out", "prisma/data/ingredient-import-candidates.json");
  const previousOutPath = path.join(process.cwd(), outPath);
  const previousStage = existsSync(previousOutPath)
    ? JSON.parse(readFileSync(previousOutPath, "utf8"))
    : null;
  const previousBySlug = new Map((previousStage?.candidates ?? []).map((c) => [c.slug, c]));

  const env = loadEnv();
  if (process.env.DATABASE_URL?.trim()) env.DATABASE_URL = process.env.DATABASE_URL.trim();
  if (process.env.USDA_FDC_KEY?.trim()) env.USDA_FDC_KEY = process.env.USDA_FDC_KEY.trim();
  const key = env.USDA_FDC_KEY;
  if (!key) {
    console.error(
      "OWNER ACTION: USDA_FDC_KEY is missing from .env — get one at https://fdc.nal.usda.gov and add it, then re-run.",
    );
    process.exit(1);
  }
  const dbUrl = env.DATABASE_URL;
  if (!dbUrl) {
    console.error("FATAL: no DATABASE_URL in .env");
    process.exit(1);
  }

  const db = new PrismaClient({ datasources: { db: { url: dbUrl } } });
  try {
    const rows = await db.ingredient.findMany({
      select: { id: true, nameEn: true },
      orderBy: { id: "asc" },
      ...(limit ? { take: limit } : {}),
    });
    // the no-DB-write proof: count before, count after, must be identical
    const before = await db.ingredient.count();

    const candidates = [];
    let exactN = 0,
      closeN = 0,
      noneN = 0;
    let detailsFallback = 0;
    for (let i = 0; i < rows.length; i++) {
      const { id: slug, nameEn } = rows[i];
      let fdcId = null;
      let selectedFood = null;
      let matchQuality = "none";
      let nutrients = { kcal: null, protein: null, carbs: null, fat: null, fiber: null };
      try {
        const search = await searchFoods(key, nameEn, slug, { refresh });
        const foods = search?.foods ?? [];
        matchQuality = matchQualityOf(foods, nameEn);
        const best = pickBestMatch(foods, nameEn);
        if (best) {
          selectedFood = best;
          fdcId = best.fdcId;
          let food = null;
          try {
            food = await fetchFood(key, fdcId, { refresh });
          } catch (e) {
            // details failed after retries: fall back to the search payload
            // (same source, per-100g) rather than losing the row
            food = best;
            detailsFallback++;
            console.warn(`  ! details fetch failed for ${slug} (${fdcId}) — using search payload: ${e.message}`);
          }
          nutrients = parseNutrients(food);
        }
      } catch (e) {
        console.warn(`  ! ${slug}: ${e.message} — staged as no-match`);
        matchQuality = "none";
      }
      if (matchQuality === "exact") exactN++;
      else if (matchQuality === "close") closeN++;
      else noneN++;

      const previous = previousBySlug.get(slug);
      const candidate = {
        slug,
        nameEn,
        fdcId,
        dataType: selectedFood?.dataType ?? null,
        matchQuality,
        nutrientsPer100: nutrients,
      };
      if (previous?.reviewed === true && previous.fdcId === fdcId) {
        candidate.reviewed = true;
        if (typeof previous.reviewNote === "string") candidate.reviewNote = previous.reviewNote;
      }
      candidates.push(candidate);
      const filled = PANEL_KEYS.filter((k) => nutrients[k] != null).length;
      console.log(
        `${matchQuality.toUpperCase().padEnd(6)} ${slug.padEnd(26)} fdc=${String(fdcId).padEnd(9)} ${filled}/5 nutrients`,
      );
      if (delay) await sleep(delay);
    }

    const after = await db.ingredient.count();
    if (before !== after) {
      throw new Error(`NO-DB-WRITE GUARD: Ingredient count moved ${before} → ${after}`);
    }

    const output = {
      meta: {
        fetchedAt: new Date().toISOString(),
        source: "usda-fooddata-central",
        dataTypes: ["Foundation", "SR Legacy", "Experimental"],
        license: "public-domain",
      },
      candidates,
    };
    const outAbs = path.join(process.cwd(), outPath);
    mkdirSync(path.dirname(outAbs), { recursive: true });
    writeFileSync(outAbs, JSON.stringify(output, null, 2) + "\n", "utf8");

    console.log(`--- ONT3a stage summary ---`);
    console.log(`ingredients queried: ${rows.length} (registry total ${before})`);
    console.log(`matchQuality: exact ${exactN} · close ${closeN} · none ${noneN}`);
    const full = candidates.filter((c) => PANEL_KEYS.every((k) => c.nutrientsPer100[k] != null)).length;
    const partial = candidates.filter(
      (c) => PANEL_KEYS.some((k) => c.nutrientsPer100[k] != null) && !PANEL_KEYS.every((k) => c.nutrientsPer100[k] != null),
    ).length;
    const empty = candidates.filter((c) => PANEL_KEYS.every((k) => c.nutrientsPer100[k] == null)).length;
    console.log(`nutrition: full ${full} · partial ${partial} · none ${empty}`);
    if (detailsFallback) console.log(`details-fetch fallbacks (used search payload): ${detailsFallback}`);
    console.log(`DB writes: NONE (Ingredient ${before} → ${after})`);
    console.log(`staged → ${outPath}`);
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
