/**
 * H2 — THE single source of truth for the recipe/article JSON blobs.
 *
 * One zod schema per row, consumed on BOTH sides:
 *   - WRITE: admin edit PUT routes parse client payloads with these rows —
 *     a content-bearing row that violates the shape → 400 with the row index.
 *   - READ: the data-layer sanitizers safeParse each stored row and drop
 *     garbage (behavior byte-identical to the pre-H2 hand-written checks).
 *
 * Caps are the EXISTING route caps (tighter than the generic H2 ceilings —
 * the strictest contract wins). Bilingual rows require content in at least
 * one locale (superRefine) — a row carrying answers but no question is the
 * canonical "malformed row".
 *
 * NOTE (documented deviations from the H2 brief, reality wins):
 *   - NutritionRow stores `label` + `dailyValue` (the seeded shape and the
 *     editor payload are exactly this); the read side maps dailyValue →
 *     daily_value on OUTPUT, as it always has.
 *   - EquipmentRow carries `image` (it always has).
 *   - link/image stay plain strings ≤500 (NOT .url()): seeded data contains
 *     relative paths, and .url() would reject them.
 */

import { z } from "zod";

/* ------------------------------------------------------------------ */
/* caps                                                                */
/* ------------------------------------------------------------------ */

export const LABEL_MAX = 200;
export const TEXT_MAX = 5000;
export const URL_MAX = 500;

/** per-row caps (the pre-H2 route caps — the strictest contract wins) */
export const ROW_CAPS = {
  faqQ: 500,
  faqA: 4000,
  scheduleTitle: 200,
  scheduleDesc: 2000,
  care: 2000,
  takeaway: 2000,
  tip: 2000,
  nutritionLabel: 120,
  nutritionAmount: 40,
  equipmentName: 200,
  /* R1/P3 — vertical builders */
  problem: 200,
  cause: 2000,
  fix: 4000,
  stage: 120,
  temp: 40,
  swapName: 200,
  swapRatio: 80,
  swapNote: 1000,
  shortLabel: 80,
} as const;

/* ------------------------------------------------------------------ */
/* helpers                                                             */
/* ------------------------------------------------------------------ */

/** optional nullable text cell (write side: "" and null both clear) */
const cell = (max: number) => z.string().max(max).optional().nullable();

/**
 * WRITE-side pre-normalization: a repeater row the user left completely
 * blank is a no-op, not an error — prune it before schema parsing so a
 * blank row in the UI never blocks a save. Content-BEARING malformed rows
 * still fail parse (400 with the row index).
 */
export function pruneEmptyRows(rows: unknown): unknown[] {
  if (!Array.isArray(rows)) return [];
  return rows.filter((row) => {
    if (!row || typeof row !== "object" || Array.isArray(row)) return true; // non-object → let the schema reject it
    const values = Object.values(row as Record<string, unknown>);
    return values.some((v) => {
      if (v === true) return true;
      if (typeof v === "string") return v.trim().length > 0;
      return v !== null && v !== undefined && v !== false && v !== "";
    });
  });
}

/**
 * Same discipline for the single-object CareBlocks blob: an object whose
 * every cell is blank normalizes to null (clear) instead of being stored.
 */
export function pruneEmptyBlocks<T>(blocks: T): T | null {
  if (!blocks || typeof blocks !== "object" || Array.isArray(blocks)) return blocks;
  const values = Object.values(blocks as Record<string, unknown>);
  const anyContent = values.some((v) => typeof v === "string" && v.trim().length > 0);
  return anyContent ? blocks : null;
}

/* ------------------------------------------------------------------ */
/* rows                                                                */
/* ------------------------------------------------------------------ */

const eitherLocale =
  (a: string, b: string) =>
  (row: unknown, ctx: z.RefinementCtx): void => {
    const r = (row ?? {}) as Record<string, unknown>;
    const va = typeof r[a] === "string" ? (r[a] as string).trim() : "";
    const vb = typeof r[b] === "string" ? (r[b] as string).trim() : "";
    if (!va && !vb) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `${a} or ${b} required`,
        path: [a],
      });
    }
  };

export const FaqRowSchema = z
  .object({
    q_fa: cell(ROW_CAPS.faqQ),
    q_en: cell(ROW_CAPS.faqQ),
    a_fa: cell(ROW_CAPS.faqA),
    a_en: cell(ROW_CAPS.faqA),
  })
  .superRefine(eitherLocale("q_fa", "q_en"));

export const ScheduleRowSchema = z
  .object({
    title_fa: cell(ROW_CAPS.scheduleTitle),
    title_en: cell(ROW_CAPS.scheduleTitle),
    desc_fa: cell(ROW_CAPS.scheduleDesc),
    desc_en: cell(ROW_CAPS.scheduleDesc),
  })
  .superRefine(eitherLocale("title_fa", "title_en"));

export const CareBlocksSchema = z.object({
  storage_fa: cell(ROW_CAPS.care),
  storage_en: cell(ROW_CAPS.care),
  reheat_fa: cell(ROW_CAPS.care),
  reheat_en: cell(ROW_CAPS.care),
  freeze_fa: cell(ROW_CAPS.care),
  freeze_en: cell(ROW_CAPS.care),
});

export const TakeawayRowSchema = z
  .object({
    text_fa: cell(ROW_CAPS.takeaway),
    text_en: cell(ROW_CAPS.takeaway),
  })
  .superRefine(eitherLocale("text_fa", "text_en"));

export const TipRowSchema = z
  .object({
    text_fa: cell(ROW_CAPS.tip),
    text_en: cell(ROW_CAPS.tip),
    is_pro_tip: z.boolean().optional(),
  })
  .superRefine(eitherLocale("text_fa", "text_en"));

/** the STORED nutrition row (label required; amount/unit/dailyValue tolerate legacy numbers via the read mapper) */
export const NutritionRowSchema = z.object({
  label: z.string().trim().min(1).max(ROW_CAPS.nutritionLabel),
  amount: z.union([z.string().max(ROW_CAPS.nutritionAmount), z.number()]),
  unit: z.union([z.string().max(ROW_CAPS.nutritionAmount), z.number()]),
  dailyValue: z
    .union([z.string().max(ROW_CAPS.nutritionAmount), z.number(), z.null()])
    .optional(),
});

export const EquipmentRowSchema = z.object({
  name: z.string().trim().min(1).max(ROW_CAPS.equipmentName),
  link: cell(URL_MAX),
  image: cell(URL_MAX),
});

/* ------------------------------------------------------------------ */
/* R1/P3 — vertical-specific builders (registry members)              */
/* ------------------------------------------------------------------ */

export const TroubleshootRowSchema = z
  .object({
    problem_fa: cell(ROW_CAPS.problem),
    problem_en: cell(ROW_CAPS.problem),
    cause_fa: cell(ROW_CAPS.cause),
    cause_en: cell(ROW_CAPS.cause),
    fix_fa: cell(ROW_CAPS.fix),
    fix_en: cell(ROW_CAPS.fix),
  })
  .superRefine(eitherLocale("problem_fa", "problem_en"));

export const TempGuideRowSchema = z
  .object({
    stage_fa: cell(ROW_CAPS.stage),
    stage_en: cell(ROW_CAPS.stage),
    temp: cell(ROW_CAPS.temp),
    note_fa: cell(ROW_CAPS.swapNote),
    note_en: cell(ROW_CAPS.swapNote),
  })
  .superRefine(eitherLocale("stage_fa", "stage_en"));

export const SubstitutionRowSchema = z
  .object({
    ingredient_fa: cell(ROW_CAPS.swapName),
    ingredient_en: cell(ROW_CAPS.swapName),
    substitute_fa: cell(ROW_CAPS.swapName),
    substitute_en: cell(ROW_CAPS.swapName),
    ratio_fa: cell(ROW_CAPS.swapRatio),
    ratio_en: cell(ROW_CAPS.swapRatio),
    note_fa: cell(ROW_CAPS.swapNote),
    note_en: cell(ROW_CAPS.swapNote),
  })
  .superRefine(eitherLocale("ingredient_fa", "ingredient_en"));

/** single-object coffee panel (every cell optional; route prunes blanks) */
export const BrewParamsSchema = z.object({
  temp_c: z.number().min(0).max(200).optional().nullable(),
  time_min: z.number().min(0).max(600).optional().nullable(),
  grind_fa: cell(ROW_CAPS.shortLabel),
  grind_en: cell(ROW_CAPS.shortLabel),
  ratio_label: cell(ROW_CAPS.shortLabel),
});

/** single-object drinks panel; serve_temp is a closed enum when present */
export const ServeParamsSchema = z.object({
  glass_fa: cell(ROW_CAPS.shortLabel),
  glass_en: cell(ROW_CAPS.shortLabel),
  ice: z.boolean().optional(),
  serve_temp: z.enum(["hot", "cold", "iced"]).optional().nullable(),
  note_fa: cell(ROW_CAPS.swapNote),
  note_en: cell(ROW_CAPS.swapNote),
});

/** Optional oven guidance stored in RecipeVariation.bakingProfileJson. */
export const BakingProfileSchema = z.object({
  tempC: z.number().min(0).max(500).optional().nullable(),
  timeMin: z.number().min(0).max(600).optional().nullable(),
  note: z.string().max(1000).optional().nullable(),
});

export type BakingProfile = {
  tempC?: number;
  timeMin?: number;
  note?: string;
};

/** Public-safe mapper for the existing variation baking-profile JSON column. */
export function sanitizeBakingProfile(raw: unknown): BakingProfile | undefined {
  const parsed = BakingProfileSchema.safeParse(raw);
  if (!parsed.success) return undefined;
  const profile: BakingProfile = {};
  if (typeof parsed.data.tempC === "number") profile.tempC = parsed.data.tempC;
  if (typeof parsed.data.timeMin === "number") profile.timeMin = parsed.data.timeMin;
  if (typeof parsed.data.note === "string" && parsed.data.note.trim()) profile.note = parsed.data.note.trim();
  return Object.keys(profile).length ? profile : undefined;
}

export const MODE_STAGE_VALUES = [
  "prep", "heat", "cook", "rest", "serve", "mix", "ferment", "shape", "proof",
  "preheat", "bake", "cool", "bloom", "pour", "steep", "finish", "build", "shake",
  "stir", "blend", "strain", "garnish",
] as const;

export const PIXEL_SCENE_VALUES = [
  "chop", "whisk", "stir", "knead", "shape", "ferment", "preheat", "bake", "boil", "fry",
  "grill", "steam", "season", "measure", "bloom", "pour", "steep", "shake", "blend",
  "strain", "chill", "serve",
] as const;

export type PixelSceneValue = (typeof PIXEL_SCENE_VALUES)[number];

/** Shared write/read contract for legacy and guided-mode recipe steps. */
export const GuidedStepSchema = z.object({
  text_fa: z.string().max(4000).default(""),
  text_en: z.string().max(4000).default(""),
  image: z.string().max(300).optional(),
  timer_min: z.number().int().min(0).max(6000).optional(),
  mode_stage: z.enum(MODE_STAGE_VALUES).optional(),
  pixel_scene: z.enum(PIXEL_SCENE_VALUES).optional(),
  duration_seconds: z.number().int().min(1).max(86400).optional(),
  water_add_g: z.number().min(0).max(200000).optional(),
  is_pro_tip: z.boolean().optional(),
  access_level: z.enum(["public", "club", "pro"]).optional(),
});

export type GuidedStep = z.infer<typeof GuidedStepSchema>;

/** Read-side whitelist; invalid rows are ignored while legacy minute timers survive. */
export function sanitizeGuidedSteps(raw: unknown): GuidedStep[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((row): GuidedStep[] => {
    const parsed = GuidedStepSchema.safeParse(row);
    return parsed.success ? [parsed.data] : [];
  });
}

/* ------------------------------------------------------------------ */
/* read-side output shapes (what the public payload carries)           */
/* ------------------------------------------------------------------ */

export interface FaqRow {
  q_fa: string;
  q_en: string;
  a_fa: string;
  a_en: string;
}
export interface ScheduleRow {
  title_fa: string;
  title_en: string;
  desc_fa?: string;
  desc_en?: string;
}
export interface CareBlocks {
  storage_fa?: string;
  storage_en?: string;
  reheat_fa?: string;
  reheat_en?: string;
  freeze_fa?: string;
  freeze_en?: string;
}
export interface TakeawayRow {
  text_fa: string;
  text_en: string;
}
export interface NutritionRow {
  label: string;
  amount: string;
  unit: string;
  daily_value?: string;
}
export interface EquipmentRow {
  name: string;
  link?: string;
  image?: string;
}
export interface TroubleshootRow {
  problem_fa: string;
  problem_en: string;
  cause_fa: string;
  cause_en: string;
  fix_fa: string;
  fix_en: string;
}
export interface TempGuideRow {
  stage_fa: string;
  stage_en: string;
  temp: string;
  note_fa?: string;
  note_en?: string;
}
export interface SubstitutionRow {
  ingredient_fa: string;
  ingredient_en: string;
  substitute_fa: string;
  substitute_en: string;
  ratio_fa?: string;
  ratio_en?: string;
  note_fa?: string;
  note_en?: string;
}
export interface BrewParams {
  temp_c?: number;
  time_min?: number;
  grind_fa?: string;
  grind_en?: string;
  ratio_label?: string;
}
export interface ServeParams {
  glass_fa?: string;
  glass_en?: string;
  ice?: true;
  serve_temp?: "hot" | "cold" | "iced";
  note_fa?: string;
  note_en?: string;
}
export interface TipRow {
  text_fa: string;
  text_en: string;
  is_pro_tip?: true;
}

/* ------------------------------------------------------------------ */
/* read-side mapping helpers (byte-identical with the pre-H2           */
/* hand-written sanitizers: garbage dropped, half-filled rows kept     */
/* with "" fallback, arrays → rows | undefined)                        */
/* ------------------------------------------------------------------ */

const trim = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const s = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const stringify = (v: unknown): string => (typeof v === "string" ? v : String(v ?? ""));

export function parseRow<T>(schema: { safeParse: (v: unknown) => { success: boolean; data?: T } }, raw: unknown): T | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const parsed = schema.safeParse(raw);
  return parsed.success ? (parsed.data as T) : null;
}

export function mapFaqRow(row: FaqRowSchemaOut): FaqRow {
  return { q_fa: trim(row.q_fa), q_en: trim(row.q_en), a_fa: trim(row.a_fa), a_en: trim(row.a_en) };
}
export function faqRowUsable(row: FaqRow): boolean {
  return !!(row.q_fa || row.q_en);
}

export function mapScheduleRow(row: ScheduleRowSchemaOut): ScheduleRow {
  const out: ScheduleRow = { title_fa: trim(row.title_fa), title_en: trim(row.title_en) };
  const dFa = trim(row.desc_fa);
  const dEn = trim(row.desc_en);
  if (dFa) out.desc_fa = dFa;
  if (dEn) out.desc_en = dEn;
  return out;
}
export function scheduleRowUsable(row: ScheduleRow): boolean {
  return !!(row.title_fa || row.title_en);
}

export function mapTipRow(row: TipRowSchemaOut): TipRow {
  const out: TipRow = { text_fa: s(row.text_fa), text_en: s(row.text_en) };
  if (row.is_pro_tip === true) out.is_pro_tip = true;
  return out;
}
export function tipRowUsable(row: TipRow): boolean {
  return !!(row.text_fa || row.text_en);
}

export function mapTakeawayRow(row: TakeawayRowSchemaOut): TakeawayRow {
  return { text_fa: s(row.text_fa), text_en: s(row.text_en) };
}
export function takeawayRowUsable(row: TakeawayRow): boolean {
  return !!(row.text_fa || row.text_en);
}

export function mapNutritionRow(row: NutritionRowSchemaOut): NutritionRow {
  const out: NutritionRow = {
    label: s(row.label),
    amount: stringify(row.amount),
    unit: stringify(row.unit),
  };
  const dv = typeof row.dailyValue === "string" ? row.dailyValue.trim() : "";
  if (dv) out.daily_value = dv;
  return out;
}export function nutritionRowUsable(row: NutritionRow): boolean {
  return !!row.label;
}

export function mapEquipmentRow(row: EquipmentRowSchemaOut): EquipmentRow {
  const out: EquipmentRow = { name: s(row.name) };
  const link = typeof row.link === "string" ? row.link.trim() : "";
  const image = typeof row.image === "string" ? row.image.trim() : "";
  if (link) out.link = link;
  if (image) out.image = image;
  return out;
}
export function equipmentRowUsable(row: EquipmentRow): boolean {
  return !!row.name;
}

export function mapCareBlocks(row: CareBlocksSchemaOut): CareBlocks {
  const out: CareBlocks = {};
  const keys: Array<[keyof CareBlocks, string | null | undefined]> = [
    ["storage_fa", row.storage_fa],
    ["storage_en", row.storage_en],
    ["reheat_fa", row.reheat_fa],
    ["reheat_en", row.reheat_en],
    ["freeze_fa", row.freeze_fa],
    ["freeze_en", row.freeze_en],
  ];
  for (const [key, value] of keys) {
    const v = typeof value === "string" ? value.trim() : "";
    if (v) out[key] = v;
  }
  return out;
}
export function careBlocksUsable(care: CareBlocks): boolean {
  return Object.keys(care).length > 0;
}

/* ------------------------------------------------------------------ */
/* R1/P3 — mappers + the params-block pruner (numbers/bools count)     */
/* ------------------------------------------------------------------ */

/**
 * Same discipline as pruneEmptyBlocks, but for the brew/serve panels:
 * numbers and booleans are content too — a block with ONLY empty strings /
 * nulls / undefined normalizes to null (clear) instead of being stored.
 */
export function pruneEmptyParams<T>(block: T): T | null {
  if (!block || typeof block !== "object" || Array.isArray(block)) return block;
  const any = Object.values(block as Record<string, unknown>).some(
    (v) =>
      (typeof v === "string" && v.trim().length > 0) ||
      typeof v === "number" ||
      v === true,
  );
  return any ? block : null;
}

export function mapTroubleshootRow(row: TroubleshootRowSchemaOut): TroubleshootRow {
  return {
    problem_fa: s(row.problem_fa),
    problem_en: s(row.problem_en),
    cause_fa: s(row.cause_fa),
    cause_en: s(row.cause_en),
    fix_fa: s(row.fix_fa),
    fix_en: s(row.fix_en),
  };
}
export function troubleshootRowUsable(row: TroubleshootRow): boolean {
  return !!(row.problem_fa || row.problem_en);
}

export function mapTempGuideRow(row: TempGuideRowSchemaOut): TempGuideRow {
  const out: TempGuideRow = {
    stage_fa: s(row.stage_fa),
    stage_en: s(row.stage_en),
    temp: s(row.temp),
  };
  const nFa = s(row.note_fa);
  const nEn = s(row.note_en);
  if (nFa) out.note_fa = nFa;
  if (nEn) out.note_en = nEn;
  return out;
}
export function tempGuideRowUsable(row: TempGuideRow): boolean {
  return !!(row.stage_fa || row.stage_en);
}

export function mapSubstitutionRow(row: SubstitutionRowSchemaOut): SubstitutionRow {
  const out: SubstitutionRow = {
    ingredient_fa: s(row.ingredient_fa),
    ingredient_en: s(row.ingredient_en),
    substitute_fa: s(row.substitute_fa),
    substitute_en: s(row.substitute_en),
  };
  for (const key of ["ratio_fa", "ratio_en", "note_fa", "note_en"] as const) {
    const v = s(row[key]);
    if (v) out[key] = v;
  }
  return out;
}
export function substitutionRowUsable(row: SubstitutionRow): boolean {
  return !!(row.ingredient_fa || row.ingredient_en);
}

export function mapBrewParams(row: BrewParamsSchemaOut): BrewParams {
  const out: BrewParams = {};
  if (typeof row.temp_c === "number") out.temp_c = row.temp_c;
  if (typeof row.time_min === "number") out.time_min = row.time_min;
  for (const key of ["grind_fa", "grind_en", "ratio_label"] as const) {
    const v = s(row[key]);
    if (v) out[key] = v;
  }
  return out;
}
export function brewParamsUsable(p: BrewParams): boolean {
  return Object.keys(p).length > 0;
}

export function mapServeParams(row: ServeParamsSchemaOut): ServeParams {
  const out: ServeParams = {};
  for (const key of ["glass_fa", "glass_en", "note_fa", "note_en"] as const) {
    const v = s(row[key]);
    if (v) out[key] = v;
  }
  if (row.ice === true) out.ice = true;
  if (row.serve_temp) out.serve_temp = row.serve_temp;
  return out;
}
export function serveParamsUsable(p: ServeParams): boolean {
  return Object.keys(p).length > 0;
}

/* inferred schema output types (cells are `string | null | undefined`) */
export type FaqRowSchemaOut = z.infer<typeof FaqRowSchema>;
export type ScheduleRowSchemaOut = z.infer<typeof ScheduleRowSchema>;
export type TipRowSchemaOut = z.infer<typeof TipRowSchema>;
export type TakeawayRowSchemaOut = z.infer<typeof TakeawayRowSchema>;
export type NutritionRowSchemaOut = z.infer<typeof NutritionRowSchema>;
export type EquipmentRowSchemaOut = z.infer<typeof EquipmentRowSchema>;
export type CareBlocksSchemaOut = z.infer<typeof CareBlocksSchema>;
export type TroubleshootRowSchemaOut = z.infer<typeof TroubleshootRowSchema>;
export type TempGuideRowSchemaOut = z.infer<typeof TempGuideRowSchema>;
export type SubstitutionRowSchemaOut = z.infer<typeof SubstitutionRowSchema>;
export type BrewParamsSchemaOut = z.infer<typeof BrewParamsSchema>;
export type ServeParamsSchemaOut = z.infer<typeof ServeParamsSchema>;
