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

/* inferred schema output types (cells are `string | null | undefined`) */
export type FaqRowSchemaOut = z.infer<typeof FaqRowSchema>;
export type ScheduleRowSchemaOut = z.infer<typeof ScheduleRowSchema>;
export type TipRowSchemaOut = z.infer<typeof TipRowSchema>;
export type TakeawayRowSchemaOut = z.infer<typeof TakeawayRowSchema>;
export type NutritionRowSchemaOut = z.infer<typeof NutritionRowSchema>;
export type EquipmentRowSchemaOut = z.infer<typeof EquipmentRowSchema>;
export type CareBlocksSchemaOut = z.infer<typeof CareBlocksSchema>;
