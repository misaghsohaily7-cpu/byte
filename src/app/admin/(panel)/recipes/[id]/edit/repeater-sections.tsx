"use client";

/**
 * repeater-sections.tsx — the eight JSON-repeater sections of the recipe
 * edit client (PHASE 1.2 / T1 / R1-P3; split from edit-client.tsx,
 * Rail 10): NUTRITION, EQUIPMENT, TIPS, SCHEDULE, FAQ, TROUBLESHOOT,
 * TEMP_GUIDE, SUBSTITUTIONS. Presentational — rows and row ops are props;
 * the `visible` prop is the vertical-builder section gate (hidden ≠
 * unmounted, so switching worlds never destroys typed rows).
 */
import { useState } from "react";
import { FlaskConical, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Surface } from "@/components/ui/surface";
import { Textarea } from "@/components/ui/textarea";

import {
  AddRowButton,
  Field,
  RepeaterRow,
  type EquipmentRow,
  type FaqRow,
  type NutritionRow,
  type ScheduleRow,
  type SubstitutionRow,
  type TempGuideRow,
  type TipRow,
  type TroubleshootRow,
} from "./edit-shared";

function Section({
  visible,
  count,
  title,
  empty,
  children,
}: {
  visible: boolean;
  count: number;
  title: string;
  empty: string;
  children: React.ReactNode;
}) {
  /* D3 — an EMPTY, not-yet-opened section is a single slim add-chip instead
     of a full-height box with "no rows yet". Clicking expands the real box;
     a section WITH rows is always expanded and never shows the chip. */
  const [opened, setOpened] = useState(false);
  const expanded = count > 0 || opened;

  if (!visible) return null;

  if (count === 0 && !expanded) {
    return (
      <Button
        type="button"
        variant="outline"
        size="sm"
        data-collapsed-section
        onClick={() => setOpened(true)}
        className="gap-2 border-dashed font-mono text-[10px] uppercase tracking-widest text-ink-soft"
      >
        <Plus className="h-3.5 w-3.5" aria-hidden /> {title}
      </Button>
    );
  }

  return (
    <Surface variant="raised" asChild className="p-4">
      <section data-section data-number-locale="latin">
        <div className="mb-4 flex items-center justify-between gap-2">
          <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
            {title} ({count})
          </p>
          {count === 0 && (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              aria-label={`collapse ${title}`}
              onClick={() => setOpened(false)}
              className="font-mono text-[9px] uppercase tracking-widest text-ink-soft hover:text-ink"
            >
              collapse
            </Button>
          )}
        </div>
        {count === 0 && <p className="mb-3 font-mono text-xs text-ink-soft">{empty}</p>}
        <div className="mb-4 space-y-3">{children}</div>
      </section>
    </Surface>
  );
}

/* ── PHASE 1.2 — NUTRITION.SYS (+ the formula calculator actions) ────── */
export function NutritionSection({
  visible,
  rows,
  update,
  addRow,
  removeRow,
  onCalculate,
  lastCalc,
  stale,
}: {
  visible: boolean;
  rows: NutritionRow[];
  update: (i: number, patch: Partial<NutritionRow>) => void;
  addRow: () => void;
  removeRow: (i: number) => void;
  /** PHASE 2 — calculate from the formula rows */
  onCalculate: () => void;
  lastCalc: { kcal: string; signature: string } | null;
  /** the formula changed since the last calculation */
  stale: boolean;
}) {
  return (
    <Section
      visible={visible}
      count={rows.length}
      title="NUTRITION.SYS"
      empty="no rows yet — add label / amount / unit per nutrient"
    >
      {rows.map((row, i) => (
        <RepeaterRow
          key={i}
          label={`ROW ${String(i + 1).padStart(2, "0")}`}
          canRemove={rows.length > 1}
          onRemove={() => removeRow(i)}
        >
          <div className="grid gap-3 md:grid-cols-4">
            <Field label="Label">
              <Input
                value={row.label}
                onChange={(e) => update(i, { label: e.target.value })}
                dir="ltr"
              />
            </Field>
            <Field label="Amount">
              <Input
                value={row.amount}
                onChange={(e) => update(i, { amount: e.target.value })}
                dir="ltr"
              />
            </Field>
            <Field label="Unit">
              <Input
                value={row.unit}
                onChange={(e) => update(i, { unit: e.target.value })}
                dir="ltr"
              />
            </Field>
            <Field label="Daily value" hint="optional">
              <Input
                value={row.dailyValue ?? ""}
                onChange={(e) => update(i, { dailyValue: e.target.value })}
                dir="ltr"
              />
            </Field>
          </div>
        </RepeaterRow>
      ))}
      <div className="flex flex-wrap gap-2 border-t-2 border-dashed border-line pt-3">
        <AddRowButton onClick={addRow}>Add Row</AddRowButton>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onCalculate}
          className="gap-1.5 font-mono text-[10px] uppercase tracking-widest"
        >
          <FlaskConical className="h-3.5 w-3.5" aria-hidden />
          Calculate from Ingredients
        </Button>
      </div>
      {/* PHASE 2 — calc status: last result + stale-formula hint */}
      {lastCalc && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Badge variant="success" size="xs" className="font-mono uppercase tracking-widest">
            last calculated: {lastCalc.kcal} kcal/serving
          </Badge>
          {stale && (
            <Badge variant="mustard" size="xs" className="font-mono uppercase tracking-widest">
              recalculate?
            </Badge>
          )}
        </div>
      )}
    </Section>
  );
}

/* ── PHASE 1.2 — EQUIPMENT.SYS ───────────────────────────────────────── */
export function EquipmentSection({
  visible,
  rows,
  update,
  addRow,
  removeRow,
}: {
  visible: boolean;
  rows: EquipmentRow[];
  update: (i: number, patch: Partial<EquipmentRow>) => void;
  addRow: () => void;
  removeRow: (i: number) => void;
}) {
  return (
    <Section visible={visible} count={rows.length} title="EQUIPMENT.SYS" empty="no rows yet — name required, link / image optional">
      {rows.map((row, i) => (
        <RepeaterRow
          key={i}
          label={`ROW ${String(i + 1).padStart(2, "0")}`}
          canRemove={rows.length > 1}
          onRemove={() => removeRow(i)}
        >
          <div className="grid gap-3 md:grid-cols-3">
            <Field label="Name">
              <Input value={row.name} onChange={(e) => update(i, { name: e.target.value })} dir="ltr" />
            </Field>
            <Field label="Link" hint="optional">
              <Input value={row.link ?? ""} onChange={(e) => update(i, { link: e.target.value })} dir="ltr" />
            </Field>
            <Field label="Image" hint="optional">
              <Input value={row.image ?? ""} onChange={(e) => update(i, { image: e.target.value })} dir="ltr" />
            </Field>
          </div>
        </RepeaterRow>
      ))}
      <div className="border-t-2 border-dashed border-line pt-3">
        <AddRowButton onClick={addRow}>Add Row</AddRowButton>
      </div>
    </Section>
  );
}

/* ── PHASE 1.2 — TIPS.SYS ────────────────────────────────────────────── */
export function TipsSection({
  visible,
  rows,
  update,
  addRow,
  removeRow,
}: {
  visible: boolean;
  rows: TipRow[];
  update: (i: number, patch: Partial<TipRow>) => void;
  addRow: () => void;
  removeRow: (i: number) => void;
}) {
  return (
    <Section visible={visible} count={rows.length} title="TIPS.SYS" empty="no rows yet — bilingual tip blocks, flag PRO tips">
      {rows.map((row, i) => (
        <RepeaterRow
          key={i}
          label={`ROW ${String(i + 1).padStart(2, "0")}`}
          canRemove={rows.length > 1}
          onRemove={() => removeRow(i)}
        >
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="Text (FA)">
              <Textarea value={row.text_fa} onChange={(e) => update(i, { text_fa: e.target.value })} dir="rtl" rows={2} />
            </Field>
            <Field label="Text (EN)">
              <Textarea value={row.text_en} onChange={(e) => update(i, { text_en: e.target.value })} dir="ltr" rows={2} />
            </Field>
          </div>
          <label className="mt-2 inline-flex cursor-pointer items-center gap-2">
            <Switch
              size="sm"
              checked={Boolean(row.is_pro_tip)}
              onCheckedChange={(v) => update(i, { is_pro_tip: v })}
            />
            <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
              Pro Tip
            </span>
          </label>
        </RepeaterRow>
      ))}
      <div className="border-t-2 border-dashed border-line pt-3">
        <AddRowButton onClick={addRow}>Add Row</AddRowButton>
      </div>
    </Section>
  );
}

/* ── T1 — SCHEDULE.SYS ───────────────────────────────────────────────── */
export function ScheduleSection({
  visible,
  rows,
  update,
  addRow,
  removeRow,
}: {
  visible: boolean;
  rows: ScheduleRow[];
  update: (i: number, patch: Partial<ScheduleRow>) => void;
  addRow: () => void;
  removeRow: (i: number) => void;
}) {
  return (
    <Section visible={visible} count={rows.length} title="SCHEDULE.SYS" empty="no rows yet — ordered timeline (e.g. day 1 mix, day 2 shape & bake)">
      {rows.map((row, i) => (
        <RepeaterRow
          key={i}
          label={`STEP ${String(i + 1).padStart(2, "0")}`}
          canRemove={rows.length > 1}
          onRemove={() => removeRow(i)}
        >
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="Title (FA)">
              <Input value={row.title_fa} onChange={(e) => update(i, { title_fa: e.target.value })} dir="rtl" />
            </Field>
            <Field label="Title (EN)">
              <Input value={row.title_en} onChange={(e) => update(i, { title_en: e.target.value })} dir="ltr" />
            </Field>
            <Field label="Description (FA)" hint="optional">
              <Textarea value={row.desc_fa ?? ""} onChange={(e) => update(i, { desc_fa: e.target.value })} dir="rtl" rows={2} />
            </Field>
            <Field label="Description (EN)" hint="optional">
              <Textarea value={row.desc_en ?? ""} onChange={(e) => update(i, { desc_en: e.target.value })} dir="ltr" rows={2} />
            </Field>
          </div>
        </RepeaterRow>
      ))}
      <div className="border-t-2 border-dashed border-line pt-3">
        <AddRowButton onClick={addRow}>Add Row</AddRowButton>
      </div>
    </Section>
  );
}

/* ── T1 — FAQ.SYS ────────────────────────────────────────────────────── */
export function FaqSection({
  visible,
  rows,
  update,
  addRow,
  removeRow,
}: {
  visible: boolean;
  rows: FaqRow[];
  update: (i: number, patch: Partial<FaqRow>) => void;
  addRow: () => void;
  removeRow: (i: number) => void;
}) {
  return (
    <Section visible={visible} count={rows.length} title="FAQ.SYS" empty="no rows yet — bilingual Q&A pairs (renders as an accordion + FAQPage JSON-LD)">
      {rows.map((row, i) => (
        <RepeaterRow
          key={i}
          label={`Q${String(i + 1).padStart(2, "0")}`}
          canRemove={rows.length > 1}
          onRemove={() => removeRow(i)}
        >
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="Question (FA)">
              <Input value={row.q_fa} onChange={(e) => update(i, { q_fa: e.target.value })} dir="rtl" />
            </Field>
            <Field label="Question (EN)">
              <Input value={row.q_en} onChange={(e) => update(i, { q_en: e.target.value })} dir="ltr" />
            </Field>
            <Field label="Answer (FA)">
              <Textarea value={row.a_fa} onChange={(e) => update(i, { a_fa: e.target.value })} dir="rtl" rows={2} />
            </Field>
            <Field label="Answer (EN)">
              <Textarea value={row.a_en} onChange={(e) => update(i, { a_en: e.target.value })} dir="ltr" rows={2} />
            </Field>
          </div>
        </RepeaterRow>
      ))}
      <div className="border-t-2 border-dashed border-line pt-3">
        <AddRowButton onClick={addRow}>Add Row</AddRowButton>
      </div>
    </Section>
  );
}

/* ── R1/P3 — TROUBLESHOOT.SYS (vertical-gated) ───────────────────────── */
export function TroubleshootSection({
  visible,
  rows,
  update,
  addRow,
  removeRow,
}: {
  visible: boolean;
  rows: TroubleshootRow[];
  update: (i: number, patch: Partial<TroubleshootRow>) => void;
  addRow: () => void;
  removeRow: (i: number) => void;
}) {
  return (
    <Section visible={visible} count={rows.length} title="TROUBLESHOOT.SYS" empty="no rows yet — problem / cause / fix per row (problem required in at least one locale)">
      {rows.map((row, i) => (
        <RepeaterRow
          key={i}
          label={`TROUBLE ${String(i + 1).padStart(2, "0")}`}
          canRemove={rows.length > 1}
          onRemove={() => removeRow(i)}
        >
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="Problem (FA)">
              <Input value={row.problem_fa} onChange={(e) => update(i, { problem_fa: e.target.value })} dir="rtl" />
            </Field>
            <Field label="Problem (EN)">
              <Input value={row.problem_en} onChange={(e) => update(i, { problem_en: e.target.value })} dir="ltr" />
            </Field>
            <Field label="Cause (FA)">
              <Textarea value={row.cause_fa} onChange={(e) => update(i, { cause_fa: e.target.value })} dir="rtl" rows={2} />
            </Field>
            <Field label="Cause (EN)">
              <Textarea value={row.cause_en} onChange={(e) => update(i, { cause_en: e.target.value })} dir="ltr" rows={2} />
            </Field>
            <Field label="Fix (FA)">
              <Textarea value={row.fix_fa} onChange={(e) => update(i, { fix_fa: e.target.value })} dir="rtl" rows={2} />
            </Field>
            <Field label="Fix (EN)">
              <Textarea value={row.fix_en} onChange={(e) => update(i, { fix_en: e.target.value })} dir="ltr" rows={2} />
            </Field>
          </div>
        </RepeaterRow>
      ))}
      <div className="border-t-2 border-dashed border-line pt-3">
        <AddRowButton onClick={addRow}>Add Row</AddRowButton>
      </div>
    </Section>
  );
}

/* ── R1/P3 — TEMP.GUIDE (vertical-gated) ─────────────────────────────── */
export function TempGuideSection({
  visible,
  rows,
  update,
  addRow,
  removeRow,
}: {
  visible: boolean;
  rows: TempGuideRow[];
  update: (i: number, patch: Partial<TempGuideRow>) => void;
  addRow: () => void;
  removeRow: (i: number) => void;
}) {
  return (
    <Section visible={visible} count={rows.length} title="TEMP.GUIDE" empty="no rows yet — stage + temp per row (mono chips on the public page)">
      {rows.map((row, i) => (
        <RepeaterRow
          key={i}
          label={`STAGE ${String(i + 1).padStart(2, "0")}`}
          canRemove={rows.length > 1}
          onRemove={() => removeRow(i)}
        >
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="Stage (FA)">
              <Input value={row.stage_fa} onChange={(e) => update(i, { stage_fa: e.target.value })} dir="rtl" />
            </Field>
            <Field label="Stage (EN)">
              <Input value={row.stage_en} onChange={(e) => update(i, { stage_en: e.target.value })} dir="ltr" />
            </Field>
            <Field label="Temp (e.g. 240°C / 460°F)">
              <Input value={row.temp} onChange={(e) => update(i, { temp: e.target.value })} dir="ltr" />
            </Field>
            <Field label="Note (FA)">
              <Input value={row.note_fa ?? ""} onChange={(e) => update(i, { note_fa: e.target.value })} dir="rtl" />
            </Field>
            <Field label="Note (EN)">
              <Input value={row.note_en ?? ""} onChange={(e) => update(i, { note_en: e.target.value })} dir="ltr" />
            </Field>
          </div>
        </RepeaterRow>
      ))}
      <div className="border-t-2 border-dashed border-line pt-3">
        <AddRowButton onClick={addRow}>Add Row</AddRowButton>
      </div>
    </Section>
  );
}

/* ── R1/P3 — SWAP.SYS (cooking/health substitutions) ─────────────────── */
export function SubstitutionsSection({
  visible,
  rows,
  update,
  addRow,
  removeRow,
}: {
  visible: boolean;
  rows: SubstitutionRow[];
  update: (i: number, patch: Partial<SubstitutionRow>) => void;
  addRow: () => void;
  removeRow: (i: number) => void;
}) {
  return (
    <Section visible={visible} count={rows.length} title="SWAP.SYS" empty="no rows yet — ingredient → substitute (with optional ratio/note)">
      {rows.map((row, i) => (
        <RepeaterRow
          key={i}
          label={`SWAP ${String(i + 1).padStart(2, "0")}`}
          canRemove={rows.length > 1}
          onRemove={() => removeRow(i)}
        >
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="Ingredient (FA)">
              <Input value={row.ingredient_fa} onChange={(e) => update(i, { ingredient_fa: e.target.value })} dir="rtl" />
            </Field>
            <Field label="Ingredient (EN)">
              <Input value={row.ingredient_en} onChange={(e) => update(i, { ingredient_en: e.target.value })} dir="ltr" />
            </Field>
            <Field label="Substitute (FA)">
              <Input value={row.substitute_fa} onChange={(e) => update(i, { substitute_fa: e.target.value })} dir="rtl" />
            </Field>
            <Field label="Substitute (EN)">
              <Input value={row.substitute_en} onChange={(e) => update(i, { substitute_en: e.target.value })} dir="ltr" />
            </Field>
            <Field label="Ratio (FA)">
              <Input value={row.ratio_fa ?? ""} onChange={(e) => update(i, { ratio_fa: e.target.value })} dir="rtl" />
            </Field>
            <Field label="Ratio (EN)">
              <Input value={row.ratio_en ?? ""} onChange={(e) => update(i, { ratio_en: e.target.value })} dir="ltr" />
            </Field>
            <Field label="Note (FA)">
              <Input value={row.note_fa ?? ""} onChange={(e) => update(i, { note_fa: e.target.value })} dir="rtl" />
            </Field>
            <Field label="Note (EN)">
              <Input value={row.note_en ?? ""} onChange={(e) => update(i, { note_en: e.target.value })} dir="ltr" />
            </Field>
          </div>
        </RepeaterRow>
      ))}
      <div className="border-t-2 border-dashed border-line pt-3">
        <AddRowButton onClick={addRow}>Add Row</AddRowButton>
      </div>
    </Section>
  );
}
