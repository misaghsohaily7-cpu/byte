"use client";

/**
 * edit-shared.tsx — shared shapes + field shells for the recipe EDIT client
 * (B3/T1/R1-P3; split from edit-client.tsx, Rail 10). Parsed repeaters,
 * plain row types (they mirror the API Zod schemas), and the small
 * presentational shells (Field / BilingualGroup / RepeaterRow /
 * AddRowButton) live here so every section file stays small.
 */
import { Plus, Trash2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { RequiredMark } from "@/components/admin/field-affordances";
import type { AuthorOption } from "@/lib/repositories/users";
import type { CalculatorFormulaItem, CalculatorIngredient } from "@/hooks/use-nutrition-calculator";

export type VariationLite = {
  servings?: number | null;
  measureMode?: "bakers" | "standard" | "ratio";
  targetPieces?: number;
  targetWeightPerPieceG?: number;
  id: string;
  slug: string;
  nameFa: string;
  nameEn: string;
  published: boolean;
  isPro: boolean;
  formulaCount: number;
  /** PHASE 2 — formula rows feed the client-side nutrition calculator */
  formula: CalculatorFormulaItem[];
};

/* PHASE 1.2 — repeater row shapes (mirror the API Zod schemas) */
export type NutritionRow = {
  label: string;
  amount: string;
  unit: string;
  dailyValue?: string | null;
};
export type EquipmentRow = { name: string; link?: string | null; image?: string | null };
export type TipRow = { text_fa: string; text_en: string; is_pro_tip?: boolean };

/* T1 — rich-content row shapes (mirror the API Zod schemas) */
export type FaqRow = { q_fa: string; q_en: string; a_fa: string; a_en: string };
export type ScheduleRow = {
  title_fa: string;
  title_en: string;
  desc_fa?: string | null;
  desc_en?: string | null;
};
export type CareShape = {
  storage_fa?: string | null;
  storage_en?: string | null;
  reheat_fa?: string | null;
  reheat_en?: string | null;
  freeze_fa?: string | null;
  freeze_en?: string | null;
};

/* R1/P3 — vertical-builder row shapes (mirror the content-json registry) */
export type TroubleshootRow = {
  problem_fa: string;
  problem_en: string;
  cause_fa: string;
  cause_en: string;
  fix_fa: string;
  fix_en: string;
};
export type TempGuideRow = {
  stage_fa: string;
  stage_en: string;
  temp: string;
  note_fa?: string | null;
  note_en?: string | null;
};
export type SubstitutionRow = {
  ingredient_fa: string;
  ingredient_en: string;
  substitute_fa: string;
  substitute_en: string;
  ratio_fa?: string | null;
  ratio_en?: string | null;
  note_fa?: string | null;
  note_en?: string | null;
};
/** brew/serve panels — inputs are strings; numbers converted on save */
export type BrewShape = {
  temp_c?: string | number | null;
  time_min?: string | number | null;
  grind_fa?: string | null;
  grind_en?: string | null;
  ratio_label?: string | null;
};
export type ServeShape = {
  glass_fa?: string | null;
  glass_en?: string | null;
  ice?: boolean;
  serve_temp?: string | null;
  note_fa?: string | null;
  note_en?: string | null;
};

/* D2 — caps (mirror editSchema in /api/admin/recipes) */
export const CAPS = {
  title: 160,
  description: 2000,
  metaTitle: 200,
  metaDescription: 400,
} as const;

export type VerticalOption = { id: string; nameFa: string; nameEn: string };
/** registry ingredient — identity fields + PHASE 2 nutrition inputs */
export type IngredientOption = CalculatorIngredient & {
  nameFa: string;
  nameEn: string;
  type: string;
  waterFactor: number;
};

export type TagOption = { id: string; slug: string; nameFa: string; nameEn: string };

export function authorLabel(a: AuthorOption): string {
  return `${a.name || a.email.split("@")[0]}${a.title ? ` · ${a.title}` : ""} (@${a.slug})`;
}

/** Defensive parse for the JSON string the server page ships (null/empty/garbage → []). */
export function parseRepeater<T>(raw: string | null): T[] {
  if (!raw) return [];
  try {
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v) ? (v as T[]) : [];
  } catch {
    return [];
  }
}

/** T1 — defensive parse for single-object JSON columns (careJson). */
export function parseJsonObject<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    const v: unknown = JSON.parse(raw);
    return v && typeof v === "object" && !Array.isArray(v) ? (v as T) : null;
  } catch {
    return null;
  }
}

export function Field({
  label,
  hint,
  required = false,
  children,
}: {
  label: string;
  hint?: string;
  /** D2 — zod requires this field on the server → mark it client-side too */
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
        {label}
        {required && <RequiredMark />}
      </span>
      {children}
      {hint && <span className="block font-mono text-[9px] text-ink-soft">{hint}</span>}
    </label>
  );
}

export function BilingualGroup({
  fa,
  en,
  required = false,
  faNode,
  enNode,
}: {
  fa: string;
  en: string;
  required?: boolean;
  faNode: React.ReactNode;
  enNode: React.ReactNode;
}) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Field label={`${fa} (FA)`} required={required}>{faNode}</Field>
      <Field label={`${en} (EN)`} required={required}>{enNode}</Field>
    </div>
  );
}

/**
 * PHASE 1.2 — DRY repeater row shell: one bordered row with a per-row
 * delete button (visible only while there is more than one row) and the
 * "add row" action rendered by the parent section under the list.
 */
export function RepeaterRow({
  label,
  onRemove,
  canRemove,
  children,
}: {
  label: string;
  onRemove: () => void;
  canRemove: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="border-2 border-line p-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="font-mono text-[9px] font-bold uppercase tracking-widest text-ink-soft">
          {label}
        </span>
        {canRemove && (
          <Button
            type="button"
            variant="destructive"
            size="sm"
            onClick={onRemove}
            aria-label={`Remove ${label}`}
            className="min-h-[24px] border-2 border-brand bg-brand-deep px-2 font-mono text-[10px] font-bold uppercase tracking-widest text-cream shadow-hard-sm hover:bg-brand-deep"
          >
            <Trash2 className="h-3 w-3" aria-hidden /> X
          </Button>
        )}
      </div>
      {children}
    </div>
  );
}

/** Shared "Add Row" button style for the three repeater sections. */
export function AddRowButton({
  onClick,
  children,
  disabled,
}: {
  onClick: () => void;
  children: React.ReactNode;
  disabled?: boolean;
}) {
  return (
    <Button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="min-h-[32px] border-2 border-ink bg-ink font-mono text-[10px] font-bold uppercase tracking-widest text-cream shadow-hard-sm hover:bg-ink-soft disabled:opacity-50"
    >
      <Plus className="mr-1 h-3.5 w-3.5" aria-hidden />
      {children}
    </Button>
  );
}

export { Input, Textarea };
