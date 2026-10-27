/**
 * BYTE — ENGINE MATH (MEGA P3). The ONE dispatch layer between the shared
 * calculator engine and the PINNED pure math libs. No formulas live here:
 * every branch is a direct call to calcPizza / calcPasta / calcScaled /
 * calcCoffee (unit tests pin engine output to those libs — if a number
 * changes, it changes in the lib, for tool and test alike).
 *
 * Pure + serializable; unit-testable without React or a browser.
 */

import type { CalculatorMathKind } from "./calculator-registry";
import type { PizzaFormulaRow } from "./dough-presets";
import type { PastaPreset } from "./dough-presets";
import { calcPizza, calcPasta } from "./dough-math";
import { calcCoffee, type CoffeeInputType } from "./coffee-math";
import type { BrewMethod } from "./coffee-presets";
import { calcScaled, type ScalerRow } from "./bread-scaler-math";
import { calculateStarterFeed, type StarterFeedRatio } from "./starter-feed-math";
import { calculatePanSizeFactor, panBaseArea, type PanShape, type PanSize } from "./pan-size-math";
import { calculateRecipeSchedule, type RecipeSchedule, type RecipeScheduleInput } from "./schedule-planner-math";
import { calculateBrineSalt, type BrineBasis } from "./brine-math";
import { calculateYeastConversion, type YeastConversionConvention, type YeastType } from "./yeast-conversion-math";
import { calculateHydrationAdjustment } from "./hydration-adjuster-math";
import { convertOvenTemperature, type OvenTemperatureUnit } from "./oven-temperature-math";
import { calculateDoughWaterTemperature, type DoughTemperatureUnit } from "./dough-temperature-math";
import { calculateIceWater, type IceWaterUnit } from "./ice-water-math";

/* ------------------------- normalized outputs ------------------------- */

export interface EngineGridRow {
  key: string;
  nameFa: string;
  nameEn: string;
  grams: number;
  /** baker's % (bakers) or ratio×100 (flour-ratio) — pre-rounded 1 decimal */
  pct: number;
  /** grid highlight (flour row / base flour) */
  highlight: boolean;
}

export type EngineOutcome =
  | {
      type: "grid";
      totalG: number;
      rows: EngineGridRow[];
      /** bread-scaler only — Σ water baker's % */
      hydration?: number;
      /** "count × weight" recap line pieces */
      count?: number;
      weightG?: number;
    }
  | { type: "brew"; coffeeG: number; waterG: number | null; beverageG: number | null; ratio: number }
  | { type: "pan-size"; shape: PanShape; from: PanSize; to: PanSize; fromArea: number; toArea: number; factor: number }
  | { type: "schedule"; plan: RecipeSchedule }
  | { type: "brine"; basis: BrineBasis; baseMassG: number; saltG: number; percent: number }
  | { type: "yeast-conversion"; from: YeastType; to: YeastType; convention: YeastConversionConvention; amountG: number; targetG: number; factor: number }
  | { type: "hydration-adjuster"; flourG: number; currentLiquidG: number; targetHydrationPct: number; currentHydrationPct: number; targetLiquidG: number; liquidChangeG: number }
  | { type: "oven-temperature"; value: number; from: OvenTemperatureUnit; convertedValue: number; to: OvenTemperatureUnit }
  | { type: "dough-temperature"; targetDoughTemp: number; roomTemp: number; flourTemp: number; frictionFactor: number; prefermentTemp?: number | null; unit: DoughTemperatureUnit; waterTemp: number; factorCount: 3 | 4; waterStatus: "below-freezing" | "above-boiling" | "usable-range" }
  | { type: "ice-water"; totalWaterG: number; tapTemperature: number; targetTemperature: number; unit: IceWaterUnit; status: "ready" | "below-freezing" | "tap-too-cold"; iceG: number; tapWaterG: number };

/* ----------------------------- dispatch ------------------------------- */

export interface BakersDoughArgs {
  mathKind: "bakers";
  /** pizza: resolved variant rows (family-variant) */
  rows?: PizzaFormulaRow[];
  /** scaler: DB recipe rows (db-families) */
  scaledRows?: ScalerRow[];
  /** scaler recap labels (recipe + variation titles, already bilingual) */
  scaled?: { titleFa: string; titleEn: string; variationNameFa: string; variationNameEn: string };
  count: number;
  weightG: number;
  factor: number;
}

export interface FlourRatioArgs {
  mathKind: "flour-ratio";
  preset: PastaPreset;
  count: number; // servings
  weightG: number; // flour per serving
  factor: number;
}

export interface BrewRatioArgs {
  mathKind: "brew-ratio";
  method: BrewMethod;
  ratio: number;
  direction: CoffeeInputType;
  amountG: number;
  factor: number;
}

export interface StarterFeedArgs {
  mathKind: "starter-feed";
  totalG: number;
  ratio: StarterFeedRatio;
}

export interface PanSizeArgs {
  mathKind: "pan-size";
  shape: PanShape;
  from: PanSize;
  to: PanSize;
}

export interface SchedulePlannerArgs extends RecipeScheduleInput {
  mathKind: "schedule-planner";
}

export interface BrinePercentArgs {
  mathKind: "brine-percent";
  waterG: number;
  produceG: number;
  percent: number;
  basis: BrineBasis;
}

export interface YeastConversionArgs {
  mathKind: "yeast-conversion";
  amountG: number;
  from: YeastType;
  to: YeastType;
  convention: YeastConversionConvention;
}

export interface HydrationAdjusterArgs {
  mathKind: "hydration-adjuster";
  flourG: number;
  currentLiquidG: number;
  targetHydrationPct: number;
}

export interface OvenTemperatureArgs {
  mathKind: "oven-temperature";
  value: number;
  from: OvenTemperatureUnit;
}

export interface DoughTemperatureArgs {
  mathKind: "dough-temperature";
  targetDoughTemp: number;
  roomTemp: number;
  flourTemp: number;
  frictionFactor: number;
  prefermentTemp?: number | null;
  unit: DoughTemperatureUnit;
}

export interface IceWaterArgs {
  mathKind: "ice-water";
  totalWaterG: number;
  tapTemperature: number;
  targetTemperature: number;
  unit: IceWaterUnit;
}

export type EngineArgs = BakersDoughArgs | FlourRatioArgs | BrewRatioArgs | StarterFeedArgs | PanSizeArgs | SchedulePlannerArgs | BrinePercentArgs | YeastConversionArgs | HydrationAdjusterArgs | OvenTemperatureArgs | DoughTemperatureArgs | IceWaterArgs;

const round1 = (n: number) => Math.round(n * 10) / 10;

export function runEngine(args: EngineArgs): EngineOutcome | null {
  switch (args.mathKind) {
    case "bakers": {
      if (args.rows && args.rows.length > 0) {
        /* pizza — identical to the old T3 client: rows-driven calcPizza */
        const result = calcPizza({ key: "engine", rows: args.rows }, args.count, args.weightG, args.factor);
        return {
          type: "grid",
          totalG: result.totalG,
          count: args.count,
          weightG: args.weightG,
          rows: result.rows
            .filter((r) => r.grams > 0.0001)
            .map((r) => ({
              key: r.key,
              nameFa: r.nameFa ?? "",
              nameEn: r.nameEn ?? "",
              grams: r.grams,
              pct: round1(r.pct ?? 0),
              highlight: r.isFlour ?? r.key === "flour",
            })),
        };
      }
      if (args.scaledRows && args.scaledRows.length > 0 && args.scaled) {
        /* bread scaler — identical to the old A.1 client */
        const result = calcScaled(
          {
            slug: "engine",
            titleFa: args.scaled.titleFa,
            titleEn: args.scaled.titleEn,
            variationNameFa: args.scaled.variationNameFa,
            variationNameEn: args.scaled.variationNameEn,
            rows: args.scaledRows,
          },
          args.weightG,
          args.count,
          args.factor,
        );
        if (!result) return null; // unscalable formula (Σ pct ≤ 0)
        return {
          type: "grid",
          totalG: result.totalG,
          count: args.count,
          weightG: args.weightG,
          hydration: result.hydration,
          rows: result.rows
            .filter((r) => r.grams > 0.0001)
            .map((r) => ({
              key: r.nameEn,
              nameFa: r.nameFa,
              nameEn: r.nameEn,
              grams: r.grams,
              pct: round1(r.pct),
              highlight: r.isFlour,
            })),
        };
      }
      return null; // nothing selected yet
    }
    case "flour-ratio": {
      const result = calcPasta(args.preset, args.count, args.weightG, args.factor);
      return {
        type: "grid",
        totalG: result.totalG,
        count: args.count,
        weightG: args.weightG,
        rows: result.rows
          .filter((r) => r.grams > 0.0001)
          .map((r) => ({
            key: r.key,
            nameFa: "",
            nameEn: "",
            grams: r.grams,
            pct: round1((r.ratio ?? 1) * 100),
            highlight: r.key === "flour",
          })),
      };
    }
    case "brew-ratio": {
      const r = calcCoffee(args.method, args.ratio, args.direction, args.amountG, args.factor);
      return { type: "brew", coffeeG: r.coffeeG, waterG: r.waterG, beverageG: r.beverageG, ratio: r.ratio };
    }
    case "starter-feed": {
      const result = calculateStarterFeed(args.totalG, args.ratio);
      if (!result) return null;
      const rows = [
        { key: "seed", nameFa: "استارتر", nameEn: "Seed starter", grams: result.seedG },
        { key: "flour", nameFa: "آرد", nameEn: "Flour", grams: result.flourG },
        { key: "water", nameFa: "آب", nameEn: "Water", grams: result.waterG },
      ];
      return {
        type: "grid",
        totalG: result.totalG,
        rows: rows.map((row) => ({
          ...row,
          pct: round1((row.grams / result.totalG) * 100),
          highlight: row.key === "seed",
        })),
      };
    }
    case "pan-size": {
      const factor = calculatePanSizeFactor(args.shape, args.from, args.to);
      if (factor === null) return null;
      return {
        type: "pan-size",
        shape: args.shape,
        from: args.from,
        to: args.to,
        fromArea: panBaseArea(args.shape, args.from),
        toArea: panBaseArea(args.shape, args.to),
        factor,
      };
    }
    case "schedule-planner": {
      const plan = calculateRecipeSchedule(args);
      return plan ? { type: "schedule", plan } : null;
    }
    case "brine-percent": {
      const result = calculateBrineSalt(args);
      return result ? { type: "brine", ...result } : null;
    }
    case "yeast-conversion": {
      const result = calculateYeastConversion(args);
      return result ? { type: "yeast-conversion", ...result } : null;
    }
    case "hydration-adjuster": {
      const result = calculateHydrationAdjustment(args);
      return result ? { type: "hydration-adjuster", ...result } : null;
    }
    case "oven-temperature": {
      const result = convertOvenTemperature(args.value, args.from);
      return result ? { type: "oven-temperature", ...result } : null;
    }
    case "dough-temperature": {
      const result = calculateDoughWaterTemperature(args);
      return result ? { type: "dough-temperature", ...result } : null;
    }
    case "ice-water": {
      const result = calculateIceWater(args);
      return result ? { type: "ice-water", ...result } : null;
    }
  }
}

/** Math-kind guard used by the engine to pick its result layout. */
export function engineIsBrew(kind: CalculatorMathKind): boolean {
  return kind === "brew-ratio";
}
