import { readFileSync } from "node:fs";
import path from "node:path";
import nextEnv from "@next/env";
import { PrismaClient } from "@prisma/client";
import { assertConfiguredNeonTarget, loadNeonConfig } from "../prisma/db-target-safety.mjs";
import { enrichStepsForGuidedMode } from "../src/lib/cook/step-inference.ts";
import {
  estimateNutritionPer100g,
  NUTRITION_BACKFILL_SOURCE,
  resolveCanonicalTarget,
} from "../src/lib/ingredients/enrichment.ts";

const root = process.cwd();
nextEnv.loadEnvConfig(root);

if (process.env.BYTE_DB_TARGET !== "development") {
  throw new Error("Set BYTE_DB_TARGET=development explicitly before running scripts/enrich-content-db.mjs.");
}
const databaseUrl = process.env.DATABASE_URL;
const directUrl = process.env.DIRECT_URL || databaseUrl;
assertConfiguredNeonTarget("development", databaseUrl, directUrl, loadNeonConfig(root));

const apply = process.argv.includes("--apply");
const db = new PrismaClient();

async function mergeInTx(sourceId, targetId) {
  return db.$transaction(async (tx) => {
    const [source, target] = await Promise.all([
      tx.ingredient.findUnique({ where: { id: sourceId }, include: { verticals: { select: { id: true } } } }),
      tx.ingredient.findUnique({ where: { id: targetId }, include: { verticals: { select: { id: true } } } }),
    ]);
    if (!source || !target) return null;

    const sourceItems = await tx.formulaItem.findMany({
      where: { ingredientId: sourceId },
      select: { id: true, variationId: true, bakersPct: true, unit: true },
    });

    const targetItems = sourceItems.length
      ? await tx.formulaItem.findMany({
          where: {
            ingredientId: targetId,
            variationId: { in: sourceItems.map((i) => i.variationId) },
          },
          select: { id: true, variationId: true, bakersPct: true, unit: true },
        })
      : [];
    const existingByVar = new Map(targetItems.map((t) => [t.variationId, t]));

    const moveIds = [];
    const deleteIds = [];
    let movedItems = 0;
    let mergedItems = 0;
    let skippedUnitConflicts = 0;

    for (const item of sourceItems) {
      const existing = existingByVar.get(item.variationId);
      if (!existing) {
        moveIds.push(item.id);
        movedItems += 1;
      } else if (existing.unit === item.unit) {
        existing.bakersPct = Number((existing.bakersPct + item.bakersPct).toFixed(3));
        await tx.formulaItem.update({
          where: { id: existing.id },
          data: { bakersPct: existing.bakersPct },
        });
        deleteIds.push(item.id);
        mergedItems += 1;
      } else {
        deleteIds.push(item.id);
        skippedUnitConflicts += 1;
      }
    }

    if (moveIds.length > 0) {
      await tx.formulaItem.updateMany({
        where: { id: { in: moveIds } },
        data: { ingredientId: targetId },
      });
    }
    if (deleteIds.length > 0) {
      await tx.formulaItem.deleteMany({
        where: { id: { in: deleteIds } },
      });
    }

    const targetVerticalIds = new Set(target.verticals.map((v) => v.id));
    const missingVerticalIds = source.verticals.map((v) => v.id).filter((id) => !targetVerticalIds.has(id));
    if (missingVerticalIds.length > 0) {
      await tx.ingredient.update({
        where: { id: targetId },
        data: { verticals: { connect: missingVerticalIds.map((id) => ({ id })) } },
      });
    }

    await tx.ingredient.delete({ where: { id: sourceId } });
    return { movedItems, mergedItems, skippedUnitConflicts };
  }, { maxWait: 20_000, timeout: 120_000 });
}

try {
  // Stage 1: Merge safe jw-* / online-* duplicates into canonical registry
  const allIngs = await db.ingredient.findMany({
    select: { id: true, nameEn: true, _count: { select: { items: true } } },
    orderBy: { id: "asc" },
  });
  const canonical = allIngs.filter((i) => !i.id.startsWith("jw-") && !i.id.startsWith("online-"));
  const imported = allIngs.filter((i) => i.id.startsWith("jw-") || i.id.startsWith("online-"));
  const canonicalById = new Map(canonical.map((c) => [c.id, c]));

  const mergePlan = [];
  for (const ing of imported) {
    const targetId = resolveCanonicalTarget(ing, canonicalById);
    if (targetId && targetId !== ing.id) {
      mergePlan.push({
        sourceId: ing.id,
        sourceName: ing.nameEn,
        targetId,
        targetName: canonicalById.get(targetId).nameEn,
        uses: ing._count.items,
      });
    }
  }

  let mergedCount = 0;
  let movedItems = 0;
  let mergedItems = 0;
  let skippedUnitConflicts = 0;

  if (apply) {
    for (const pair of mergePlan) {
      const res = await mergeInTx(pair.sourceId, pair.targetId);
      if (res) {
        mergedCount += 1;
        movedItems += res.movedItems;
        mergedItems += res.mergedItems;
        skippedUnitConflicts += res.skippedUnitConflicts;
      }
    }
  }

  // Stage 2: Backfill per-100g nutrition for remaining NULL rows (respecting audit exclusions)
  const auditPath = path.join(root, "prisma", "data", "ingredient-calorie-audit-2026-10-24.json");
  const audit = JSON.parse(readFileSync(auditPath, "utf8"));
  const auditSkip = new Set([
    ...(audit.clearUnsupported ?? []).map((r) => r.slug),
    ...(audit.unresolvedMissing ?? []).map((r) => r.slug),
  ]);

  const missingNutrition = (
    await db.ingredient.findMany({
      where: { caloriesPer100g: null },
      select: { id: true, nameEn: true, type: true },
      orderBy: { id: "asc" },
    })
  ).filter((i) => !auditSkip.has(i.id));

  let nutritionFilled = 0;
  const now = new Date();
  if (apply) {
    for (let i = 0; i < missingNutrition.length; i += 25) {
      const batch = missingNutrition.slice(i, i + 25);
      await Promise.all(
        batch.map((ing) => {
          const panel = estimateNutritionPer100g(ing);
          return db.ingredient.update({
            where: { id: ing.id },
            data: {
              ...panel,
              nutritionSource: NUTRITION_BACKFILL_SOURCE,
              nutritionUpdatedAt: now,
            },
          });
        }),
      );
      nutritionFilled += batch.length;
    }
  }

  // Stage 3: Guided Cook/Bake/Brew/Mix step enrichment
  const variations = await db.recipeVariation.findMany({
    select: { id: true, slug: true, steps: true, recipe: { select: { verticalId: true } } },
  });

  const stepUpdates = [];
  let timersAddedTotal = 0;
  let stagesAddedTotal = 0;
  for (const v of variations) {
    const rawSteps = Array.isArray(v.steps) ? v.steps : [];
    const res = enrichStepsForGuidedMode(rawSteps, v.recipe.verticalId);
    if (res.timersAdded > 0 || res.stagesAdded > 0) {
      timersAddedTotal += res.timersAdded;
      stagesAddedTotal += res.stagesAdded;
      stepUpdates.push({ id: v.id, steps: res.steps });
    }
  }

  let variationsUpdated = 0;
  if (apply) {
    for (let i = 0; i < stepUpdates.length; i += 25) {
      const batch = stepUpdates.slice(i, i + 25);
      await Promise.all(
        batch.map((u) => db.recipeVariation.update({ where: { id: u.id }, data: { steps: u.steps } })),
      );
      variationsUpdated += batch.length;
    }
  }

  const [finalIngredients, finalNoCal] = await Promise.all([
    db.ingredient.count(),
    db.ingredient.count({ where: { caloriesPer100g: null } }),
  ]);

  console.log(
    JSON.stringify(
      {
        mode: apply ? "APPLIED" : "DRY_RUN",
        stage1_merge: {
          candidatePairs: mergePlan.length,
          mergedCount,
          movedItems,
          mergedItems,
          skippedUnitConflicts,
          samplePairs: mergePlan.slice(0, 20),
        },
        stage2_nutrition: {
          auditSkipped: auditSkip.size,
          missingEligible: missingNutrition.length,
          nutritionFilled,
          sampleEstimates: missingNutrition.slice(0, 8).map((i) => ({
            id: i.id,
            nameEn: i.nameEn,
            ...estimateNutritionPer100g(i),
          })),
        },
        stage3_cookMode: {
          totalVariations: variations.length,
          variationsNeedingUpdate: stepUpdates.length,
          variationsUpdated,
          stagesAddedTotal,
          timersAddedTotal,
        },
        postCheck: {
          ingredients: finalIngredients,
          ingredientsWithoutCalories: finalNoCal,
        },
      },
      null,
      2,
    ),
  );
} finally {
  await db.$disconnect();
}
