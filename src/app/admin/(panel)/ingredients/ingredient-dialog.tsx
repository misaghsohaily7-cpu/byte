"use client";

/**
 * ingredient-dialog.tsx — ONT1/UI2 components (split from
 * ingredients-client.tsx, Rail 10): the CREATE dialog and the shared
 * EDIT/PROMOTE dialog (a sandbox row promotes by gaining a world through
 * the same form and the same PATCH). Controlled; drafts live in the shell.
 */
import { LoaderCircle } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { INGREDIENT_GROUP_VOCAB } from "@/lib/admin/vertical-builders";
import { toNumber } from "@/lib/bread-math";
import { cn } from "@/lib/utils";
import { IngredientUsageList } from "@/components/admin/ingredient-usage-list";
import type { IngredientUsageItem } from "@/lib/repositories/taxonomy";

import {
  inputCls,
  labelCls,
  TYPES,
  toggleIn,
  type CreateFormState,
  type EditDraft,
  type TagOpt,
  type VerticalOpt,
} from "./ingredient-shared";

/**
 * EDIT/PROMOTE dialog — base fields + master-ingredient ontology (also the
 * UI2 PROMOTION dialog: a sandbox row promotes by gaining a world through
 * the same form and the same PATCH).
 */
export function IngredientEditDialog({
  editing,
  promoting,
  busy,
  verticals,
  allergenTags,
  dietaryTags,
  usageItems,
  usageLoading,
  onEditingChange,
  onSave,
  onClose,
}: {
  editing: EditDraft | null;
  promoting: boolean;
  busy: string | null;
  verticals: VerticalOpt[];
  allergenTags: TagOpt[];
  dietaryTags: TagOpt[];
  /** Rail E7 — recipes this ingredient feeds (drill-down). */
  usageItems: IngredientUsageItem[];
  usageLoading: boolean;
  onEditingChange: (next: EditDraft) => void;
  onSave: () => void;
  onClose: () => void;
}) {
  const set = (patch: Partial<EditDraft>) => {
    if (editing) onEditingChange({ ...editing, ...patch });
  };

  return (
    <AlertDialog open={!!editing} onOpenChange={(o) => !o && onClose()}>
      <AlertDialogContent className="max-w-lg surface-raised" dir="ltr">
        <AlertDialogHeader>
          <AlertDialogTitle className="font-mono text-sm font-bold uppercase tracking-widest">
            {promoting ? (
              <>Promote ingredient <span dir="rtl">ارتقای ماده</span> <span className="text-ink-soft">· {editing?.id}</span></>
            ) : (
              <>Edit ingredient <span className="text-ink-soft">· {editing?.id}</span></>
            )}
          </AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="max-h-[70vh] space-y-3 overflow-y-auto font-mono text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label className={labelCls}>نام فارسی</Label>
                  <Input dir="rtl" value={editing?.nameFa ?? ""} onChange={(e) => set({ nameFa: e.target.value })} className="h-9 border-2 border-border bg-cream text-right" />
                </div>
                <div className="space-y-1">
                  <Label className={labelCls}>English name</Label>
                  <Input value={editing?.nameEn ?? ""} onChange={(e) => set({ nameEn: e.target.value })} className="h-9 border-2 border-border bg-cream font-mono" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label className={labelCls}>type</Label>
                  <Select value={editing?.type ?? "flour"} onValueChange={(v) => set({ type: v })}>
                    <SelectTrigger aria-label="ingredient type" className={cn(inputCls, "w-full")}><SelectValue /></SelectTrigger>
                    <SelectContent className="border-2 border-border font-mono text-xs">
                      {TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                {editing?.verticalIds.some((vertical) =>
                  (vertical === "bakery" && editing.defaultGroups.bakery === "LIQUIDS") ||
                  (vertical === "pastry" && editing.defaultGroups.pastry === "LIQUIDS")
                ) && (
                  <div className="space-y-1">
                    <Label className={labelCls}>dough water factor</Label>
                    <Input inputMode="decimal" value={String(editing.waterFactor)} onChange={(e) => set({ waterFactor: toNumber(e.target.value) })} className={cn(inputCls, "text-right")} />
                    <p className="font-mono text-[8px] text-ink-soft">Approximate water content; only used for bakery/pastry dough hydration, never calories.</p>
                  </div>
                )}
                <div className="space-y-1">
                  <Label className={labelCls}>unit</Label>
                  <Input value={editing?.unit ?? ""} onChange={(e) => set({ unit: e.target.value || null })} className={cn(inputCls)} />
                </div>
              </div>

              {/* Curated conversion facts: cross-dimension conversions are
                  hidden from the recipe UI until these values are supplied. */}
              <div className="space-y-2 border-t-2 border-line pt-2">
                <Label className={labelCls}>measurement facts · optional, only enter verified values</Label>
                <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1">
                  <Label className={labelCls}>density · g/ml</Label>
                  <Input inputMode="decimal" type="number" step="any" min="0" placeholder="—" dir="ltr" value={editing?.density ?? ""} onChange={(e) => set({ density: e.target.value })} className={cn(inputCls, "text-right")} />
                </div>
                <div className="space-y-1">
                  <Label className={labelCls}>BYTE cup · g/240 ml</Label>
                  <Input inputMode="decimal" type="number" step="any" min="0" placeholder="—" dir="ltr" value={editing?.cupWeight ?? ""} onChange={(e) => set({ cupWeight: e.target.value })} className={cn(inputCls, "text-right")} />
                </div>
                <div className="space-y-1">
                  <Label className={labelCls}>piece · g/item</Label>
                  <Input inputMode="decimal" type="number" step="any" min="0" placeholder="—" dir="ltr" value={editing?.pieceWeight ?? ""} onChange={(e) => set({ pieceWeight: e.target.value })} className={cn(inputCls, "text-right")} />
                </div>
                </div>
                <p className="font-mono text-[8px] leading-relaxed text-ink-soft">A blank value disables conversions that need it. Cup weight is for BYTE's 240 ml cup; piece weight is only a representative count conversion.</p>
              </div>
              <div className="grid grid-cols-2 gap-2 border-t-2 border-line pt-2">
                <div className="space-y-1">
                  <Label className={labelCls}>gtin</Label>
                  <Input value={editing?.gtin ?? ""} placeholder="8–14 digits" dir="ltr" onChange={(e) => set({ gtin: e.target.value.replace(/[^\d]/g, "") })} className={cn(inputCls, "font-mono")} />
                </div>
                <div className="space-y-1">
                  <Label className={labelCls}>foodon id</Label>
                  <Input value={editing?.foodonId ?? ""} placeholder="FOODON:0000000 — curated later" dir="ltr" onChange={(e) => set({ foodonId: e.target.value })} className={cn(inputCls, "font-mono")} />
                </div>
              </div>

              {/* ONT1 — vertical worlds (multi-select chips) */}
              <div className="space-y-1.5 border-t-2 border-line pt-2">
                <Label className={labelCls}>verticals</Label>
                <div className="flex flex-wrap gap-1.5">
                  {verticals.map((v) => {
                    const on = editing?.verticalIds.includes(v.id) ?? false;
                    return (
                      <Button
                        key={v.id}
                        type="button"
                        size="xs"
                        variant={on ? "ink" : "outline"}
                        aria-pressed={on}
                        onClick={() => set({ verticalIds: toggleIn(editing?.verticalIds ?? [], v.id) })}
                        className="font-mono text-[10px] uppercase tracking-widest"
                      >
                        {v.id}
                      </Button>
                    );
                  })}
                  {verticals.length === 0 && <Badge variant="muted" size="xs">registry loading…</Badge>}
                </div>
              </div>

              {/* ONT1 — default group per chosen vertical (builder vocab) */}
              {(editing?.verticalIds.length ?? 0) > 0 && (
                <div className="space-y-2 border-t-2 border-line pt-2">
                  <Label className={labelCls}>default group · per vertical</Label>
                  {editing!.verticalIds.map((vid) => {
                    const vocab = INGREDIENT_GROUP_VOCAB[vid] ?? ["BASE"];
                    return (
                      <div key={vid} className="grid grid-cols-2 items-center gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-ink-soft">{vid}</span>
                        <Select value={editing!.defaultGroups[vid] ?? ""} onValueChange={(val) => set({ defaultGroups: { ...editing!.defaultGroups, [vid]: val } })}>
                          <SelectTrigger aria-label={`default group for ${vid}`} className={cn(inputCls, "w-full")}><SelectValue placeholder="— none —" /></SelectTrigger>
                          <SelectContent className="font-mono text-xs">
                            {vocab.map((grp) => <SelectItem key={grp} value={grp}>{grp}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* ONT1 — EU-14 allergens (from the allergen tag group) */}
              <div className="space-y-1.5 border-t-2 border-line pt-2">
                <Label className={labelCls}>allergens · EU-14</Label>
                <div className="flex flex-wrap gap-1.5">
                  {allergenTags.map((t) => {
                    const on = editing?.allergenTagSlugs.includes(t.slug) ?? false;
                    return (
                      <Button
                        key={t.slug}
                        type="button"
                        size="xs"
                        variant={on ? "default" : "outline"}
                        aria-pressed={on}
                        title={t.nameFa}
                        onClick={() => set({ allergenTagSlugs: toggleIn(editing?.allergenTagSlugs ?? [], t.slug) })}
                        className="font-mono text-[10px] uppercase tracking-widest"
                      >
                        {t.slug}
                      </Button>
                    );
                  })}
                  {allergenTags.length === 0 && <span className="text-[10px] text-ink-soft">no allergen tags loaded</span>}
                </div>
              </div>

              {/* UI2 — dietary facet (vegan / gluten-free …), merged with the
                  allergens into the one tag relation server-side */}
              {dietaryTags.length > 0 && (
                <div className="space-y-1.5 border-t-2 border-line pt-2">
                  <Label className={labelCls}>dietary</Label>
                  <div className="flex flex-wrap gap-1.5">
                    {dietaryTags.map((t) => {
                      const on = editing?.dietaryTagSlugs.includes(t.slug) ?? false;
                      return (
                        <Button
                          key={t.slug}
                          type="button"
                          size="xs"
                          variant={on ? "success" : "outline"}
                          aria-pressed={on}
                          title={t.nameFa}
                          onClick={() => set({ dietaryTagSlugs: toggleIn(editing?.dietaryTagSlugs ?? [], t.slug) })}
                          className="font-mono text-[10px] uppercase tracking-widest"
                        >
                          {t.slug}
                        </Button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* UI2/ONT3b — per-100 g reference panel. Optional on every
                  field: a partially-filled panel is honest (G1 — an empty
                  side means UNKNOWN, it is never stored as 0). */}
              <div className="space-y-1 border-t-2 border-line pt-2">
                <Label className={labelCls}>nutrition · per 100 g · optional</Label>
                <div className="grid grid-cols-5 gap-1.5">
                  {([
                    ["kcal", "kcal"],
                    ["protein", "protein g"],
                    ["carbs", "carbs g"],
                    ["fat", "fat g"],
                    ["fiber", "fiber g"],
                  ] as const).map(([key, lbl]) => (
                    <div key={key} className="space-y-0.5">
                      <span className="font-mono text-[8px] uppercase tracking-wide text-ink-soft">{lbl}</span>
                      <Input
                        inputMode="decimal"
                        placeholder="—"
                        dir="ltr"
                        value={editing?.[key] ?? ""}
                        onChange={(e) => set({ [key]: e.target.value })}
                        className={cn(inputCls, "h-8 text-right")}
                      />
                    </div>
                  ))}
                </div>
                <p className="font-mono text-[8px] text-ink-soft/60">fill later is fine — empty means unknown, not zero</p>
              </div>

              {/* Rail E7 — IMPACT DRILL-DOWN: which recipes this ingredient
                  feeds, so nutrition/unit edits and removals are assessed
                  BEFORE they land. Count is RECIPES (not formula rows); drafts
                  are marked so unpublished impact is obvious. */}
              <details className="border-t-2 border-line pt-2">
                <summary className="cursor-pointer font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">
                  {usageLoading
                    ? "Used in … · checking"
                    : `Used in ${usageItems.length} recipe${usageItems.length === 1 ? "" : "s"}`}
                </summary>
                <IngredientUsageList items={usageItems} loading={usageLoading} />
              </details>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="border-2 border-border bg-surface font-mono text-xs uppercase">Cancel · <span dir="rtl">لغو</span></AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => { e.preventDefault(); onSave(); }}
            disabled={busy === "edit"}
            className="border-2 border-border bg-brand font-mono text-xs uppercase text-surface disabled:opacity-50"
          >
            {busy === "edit" ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : "Save · ذخیره"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** CREATE dialog (form fields; the POST lives in the shell). */
export function IngredientCreateDialog({
  open,
  onOpenChange,
  busy,
  draft,
  onDraftChange,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  busy: string | null;
  draft: CreateFormState;
  onDraftChange: (next: CreateFormState) => void;
  /** submit the create form (the shell owns the fetch round-trip) */
  onSubmit: (e: React.FormEvent) => void;
}) {
  const set = (patch: Partial<CreateFormState>) => onDraftChange({ ...draft, ...patch });
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="max-w-sm surface-raised" dir="ltr">
        <AlertDialogHeader>
          <AlertDialogTitle className="font-mono text-sm font-bold uppercase tracking-widest">New ingredient</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <form onSubmit={onSubmit} className="space-y-2 font-mono text-xs" aria-label="create ingredient">
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label className={labelCls}>نام فارسی *</Label>
                  <Input dir="rtl" value={draft.nameFa} onChange={(e) => set({ nameFa: e.target.value })} required className="h-9 border-2 border-border bg-cream text-right" />
                </div>
                <div className="space-y-1">
                  <Label className={labelCls}>English name</Label>
                  <Input value={draft.nameEn} onChange={(e) => set({ nameEn: e.target.value })} className="h-9 border-2 border-border bg-cream font-mono" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label className={labelCls}>type</Label>
                  <Select value={draft.type} onValueChange={(v) => set({ type: v })}>
                    <SelectTrigger aria-label="new ingredient type" className={cn(inputCls, "w-full")}><SelectValue /></SelectTrigger>
                    <SelectContent className="border-2 border-border font-mono text-xs">
                      {TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className={labelCls}>unit</Label>
                  <Input value={draft.unit} onChange={(e) => set({ unit: e.target.value })} className={cn(inputCls)} />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 border-t-2 border-line pt-2">
                <div className="space-y-1">
                  <Label className={labelCls}>density · g/ml</Label>
                  <Input inputMode="decimal" type="number" step="any" min="0" placeholder="—" value={draft.density} onChange={(e) => set({ density: e.target.value })} className={cn(inputCls, "text-right")} />
                </div>
                <div className="space-y-1">
                  <Label className={labelCls}>BYTE cup · g</Label>
                  <Input inputMode="decimal" type="number" step="any" min="0" placeholder="—" value={draft.cupWeight} onChange={(e) => set({ cupWeight: e.target.value })} className={cn(inputCls, "text-right")} />
                </div>
                <div className="space-y-1">
                  <Label className={labelCls}>piece · g</Label>
                  <Input inputMode="decimal" type="number" step="any" min="0" placeholder="—" value={draft.pieceWeight} onChange={(e) => set({ pieceWeight: e.target.value })} className={cn(inputCls, "text-right")} />
                </div>
              </div>
            </form>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="border-2 border-border bg-surface font-mono text-xs uppercase">Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => { e.preventDefault(); onSubmit(e as unknown as React.FormEvent); }}
            disabled={busy === "create" || !draft.nameFa.trim()}
            className="border-2 border-border bg-brand font-mono text-xs uppercase text-surface"
          >
            {busy === "create" ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : "Create"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
