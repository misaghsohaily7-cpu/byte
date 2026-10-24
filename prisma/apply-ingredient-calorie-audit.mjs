import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";

const audit = JSON.parse(readFileSync("prisma/data/ingredient-calorie-audit-2026-10-24.json", "utf8"));
const applyChanges = process.argv.includes("--apply");
const envText = readFileSync(".env", "utf8");
const databaseUrl = envText.match(/^\s*DATABASE_URL\s*=\s*"?([^"\r\n]+)"?\s*$/m)?.[1];
if (!databaseUrl) throw new Error("DATABASE_URL missing from .env");

const db = new PrismaClient({ datasources: { db: { url: databaseUrl } } });
const auditAt = new Date(`${audit.reviewedAt}T12:00:00.000Z`);
const sourceFor = (record) => {
  const source = audit.sources[record.source];
  if (!source) throw new Error(`Unknown source ${record.source} for ${record.slug}`);
  return `${source.name}${record.sourceId ? ` #${record.sourceId}` : ""}`;
};
const isFiniteKcal = (value) => value === null || (typeof value === "number" && Number.isFinite(value) && value >= 0);

try {
  const seen = new Set();
  const changeSpecs = [];
  for (const record of audit.records) {
    if (seen.has(record.slug)) throw new Error(`Duplicate audit record: ${record.slug}`);
    seen.add(record.slug);
    if (!isFiniteKcal(record.previousKcal) || !isFiniteKcal(record.kcalPer100g)) {
      throw new Error(`Invalid kcal value in ${record.slug}`);
    }
    changeSpecs.push({
      slug: record.slug,
      expected: record.previousKcal,
      next: record.kcalPer100g,
      source: sourceFor(record),
      note: record.note ?? null,
    });
  }
  for (const record of audit.clearUnsupported) {
    if (seen.has(record.slug)) throw new Error(`Duplicate audit record: ${record.slug}`);
    seen.add(record.slug);
    if (!isFiniteKcal(record.previousKcal) || record.previousKcal === null) {
      throw new Error(`Invalid previous kcal in ${record.slug}`);
    }
    changeSpecs.push({
      slug: record.slug,
      expected: record.previousKcal,
      next: null,
      source: `No reliable per-100-g record; prior value cleared (${audit.reviewedAt})`,
      note: record.reason,
    });
  }

  const apply = async (tx) => {
    const rows = await tx.ingredient.findMany({
      where: { id: { in: changeSpecs.map((item) => item.slug) } },
      select: { id: true, nameEn: true, caloriesPer100g: true, nutritionSource: true },
    });
    const byId = new Map(rows.map((row) => [row.id, row]));
    const conflicts = [];
    for (const item of changeSpecs) {
      const row = byId.get(item.slug);
      if (!row) {
        conflicts.push(`${item.slug}: ingredient row not found`);
        continue;
      }
      if (row.caloriesPer100g !== item.expected) {
        conflicts.push(`${item.slug}: expected ${item.expected}, found ${row.caloriesPer100g}`);
      }
    }
    if (conflicts.length) throw new Error(`Audit precondition conflict:\n${conflicts.join("\n")}`);

    const summary = { fills: 0, valueCorrections: 0, sourceReviews: 0, clearedUnsupported: 0 };
    for (const item of changeSpecs) {
      const old = byId.get(item.slug).caloriesPer100g;
      if (old === null && item.next !== null) summary.fills += 1;
      else if (old !== item.next) summary.valueCorrections += 1;
      else summary.sourceReviews += 1;
      if (old !== null && item.next === null) summary.clearedUnsupported += 1;
    }

    if (applyChanges) {
      for (const item of changeSpecs) {
        await tx.ingredient.update({
          where: { id: item.slug },
          data: {
            caloriesPer100g: item.next,
            nutritionSource: item.source,
            nutritionUpdatedAt: auditAt,
          },
        });
      }
    }
    return { ...summary, totalRecords: changeSpecs.length, mode: applyChanges ? "APPLIED" : "DRY RUN" };
  };

  const summary = applyChanges
    ? await db.$transaction(apply, { timeout: 120_000 })
    : await apply(db);
  console.log(JSON.stringify(summary, null, 2));
} finally {
  await db.$disconnect();
}
