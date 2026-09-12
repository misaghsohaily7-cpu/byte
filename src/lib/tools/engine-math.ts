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
  | { type: "brew"; coffeeG: number; waterG: number; ratio: number };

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

export type EngineArgs = BakersDoughArgs | FlourRatioArgs | BrewRatioArgs;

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
      return { type: "brew", coffeeG: r.coffeeG, waterG: r.waterG, ratio: r.ratio };
    }
  }
}

/** Math-kind guard used by the engine to pick its result layout. */
export function engineIsBrew(kind: CalculatorMathKind): boolean {
  return kind === "brew-ratio";
}
