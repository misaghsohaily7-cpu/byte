"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { LoaderCircle, Plus, Shapes } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { cn } from "@/lib/utils";
import { toNumber } from "@/lib/bread-math";
import { INGREDIENT_GROUP_VOCAB } from "@/lib/admin/vertical-builders";
import {
  filterIngredientsForVertical,
  isSharedAcrossWorlds,
  sortByRelevance,
} from "@/lib/admin/ingredient-filter";
import {
  applyBulkOntology,
  bulkGroupsForSelectedVerticals,
  bulkPayloadFromResult,
  isBulkOpEmpty,
  type BulkOntologyOp,
} from "@/lib/admin/bulk-edit";

export type IngredientRow = {
  id: string;
  nameFa: string;
  nameEn: string;
  type: string;
  waterFactor: number;
  unit: string | null;
  usageCount: number;
  /* ONT1 — master-ingredient ontology (admin flight only) */
  foodonId: string | null;
  gtin: string | null;
  densityGperMl: number | null;
  defaultGroupJson: Record<string, string> | null;
  verticalIds: string[];
  allergenTagSlugs: string[];
  /* R2a — full facet-tag view for the vertical/tag filters */
  tagSlugs: string[];
  tagGroups: string[];
  /* ONT3b — the per-100 g panel + provenance (read-only display context;
     the editor writes through nutritionPer100 on save) */
  caloriesPer100g: number | null;
  proteinPer100g: number | null;
  carbsPer100g: number | null;
  fatPer100g: number | null;
  fiberPer100g: number | null;
  nutritionSource: string | null;
  nutritionUpdatedAt: string | null;
};

type VerticalOpt = { id: string; nameFa: string; nameEn: string };
type TagOpt = { id: string; slug: string; nameFa: string; nameEn: string; group: string | null };

/* REG1a/b — the registry `type` column is OPEN; this is the vocabulary the
 * create/edit select offers. It must cover every type the seeds write
 * (prisma/seed-registry-p1.mjs, parts 1–2) or editing a seeded row would
 * silently retype it. Unknown values still RENDER (the chip prints the raw
 * string); this list is the editable set. */
const TYPES = [
  "flour", "water", "salt", "leaven", "fat", "additive",
  "dairy", "egg", "fruit", "grain", "herb", "legume", "liquid",
  "nut", "produce", "protein", "spice", "sweetener", "other",
];

/** Dialog draft — ontology numbers as STRINGS ("" = null) for controlled inputs. */
export type EditDraft = {
  id: string;
  nameFa: string;
  nameEn: string;
  type: string;
  waterFactor: number;
  unit: string | null;
  foodonId: string;
  gtin: string;
  density: string;
  verticalIds: string[];
  allergenTagSlugs: string[];
  dietaryTagSlugs: string[];
  defaultGroups: Record<string, string>;
  /* UI2 — per-100 g panel as strings ("" = null/cleared) */
  kcal: string;
  protein: string;
  carbs: string;
  fat: string;
  fiber: string;
  /* read-only context (never posted — drives the "affects N recipes" guard) */
  usageCount: number;
};

/** UI2 — sandbox rows: created on-type in a builder with NO vertical.
 * Invisible to every vertical picker until promoted. */
export function needsMapping(row: { verticalIds: string[] }): boolean {
  return row.verticalIds.length === 0;
}

/** dietary chips are a facet of the full tagSlugs list — split them out for
 * the draft (allergens come pre-split from the ontology projection). */
function toDraft(g: IngredientRow, dietarySlugs: Set<string>): EditDraft {
  return {
    id: g.id,
    nameFa: g.nameFa,
    nameEn: g.nameEn,
    type: g.type,
    waterFactor: g.waterFactor,
    unit: g.unit,
    foodonId: g.foodonId ?? "",
    gtin: g.gtin ?? "",
    density: g.densityGperMl == null ? "" : String(g.densityGperMl),
    verticalIds: [...g.verticalIds],
    allergenTagSlugs: [...g.allergenTagSlugs],
    dietaryTagSlugs: g.tagSlugs.filter((s) => dietarySlugs.has(s)),
    defaultGroups: { ...(g.defaultGroupJson ?? {}) },
    kcal: g.caloriesPer100g == null ? "" : String(g.caloriesPer100g),
    protein: g.proteinPer100g == null ? "" : String(g.proteinPer100g),
    carbs: g.carbsPer100g == null ? "" : String(g.carbsPer100g),
    fat: g.fatPer100g == null ? "" : String(g.fatPer100g),
    fiber: g.fiberPer100g == null ? "" : String(g.fiberPer100g),
    usageCount: g.usageCount,
  };
}

/** "" → null, garbage → null (G1: an empty side means UNKNOWN, never 0) */
function numOrNull(s: string): number | null {
  const n = Number(s);
  return s.trim() === "" || !Number.isFinite(n) ? null : n;
}

/**
 * UI2 — the PATCH body for edit AND promote (the promotion dialog IS the edit
 * dialog; the body must be identical). PURE so the contract is pinned: the
 * nutrition panel ships as numbers|null (an empty side CLEARS the column,
 * never writes 0), dietary tags ship alongside allergens, ontology strings
 * collapse "" → null.
 */
export function patchPayloadFromDraft(d: EditDraft) {
  return {
    nameFa: d.nameFa.trim(),
    nameEn: d.nameEn.trim(),
    type: d.type,
    waterFactor: d.waterFactor,
    unit: d.unit,
    foodonId: d.foodonId.trim() || null,
    gtin: d.gtin.trim() || null,
    densityGperMl: d.density.trim() === "" ? null : Number(d.density),
    verticalIds: d.verticalIds,
    allergenTagSlugs: d.allergenTagSlugs,
    dietaryTagSlugs: d.dietaryTagSlugs,
    defaultGroupJson: d.defaultGroups,
    nutritionPer100: {
      kcal: numOrNull(d.kcal),
      protein: numOrNull(d.protein),
      carbs: numOrNull(d.carbs),
      fat: numOrNull(d.fat),
      fiber: numOrNull(d.fiber),
    },
  };
}

const toggleIn = (arr: string[], v: string): string[] =>
  arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v];

/**
 * UI2 — the PROMOTION QUEUE table (presentational; the sandbox FILTER is
 * needsMapping, applied by the parent). A sandbox row was created on-type in
 * a builder with no vertical — invisible to every picker until promoted.
 * PROMOTE opens the shared ingredient dialog; DELETE goes through the same
 * confirmation the registry table uses (server blocks in-use rows).
 */
export function PromotionQueue({
  rows,
  onPromote,
  onDelete,
  busy,
}: {
  rows: IngredientRow[];
  onPromote: (row: IngredientRow) => void;
  onDelete: (row: IngredientRow) => void;
  busy: string | null;
}) {
  if (rows.length === 0) {
    return (
      <div className="border-2 border-dashed border-line bg-surface p-8 text-center">
        <Shapes className="mx-auto mb-2 h-6 w-6 text-ink-soft" aria-hidden />
        <p className="font-mono text-xs text-ink-soft">
          No sandbox ingredients · <span dir="rtl">هیچ ماده سندباکس وجود ندارد</span>
        </p>
        <p className="mt-1 font-mono text-[10px] text-ink-soft/70">
          rows typed into a builder with no world land here · صف پس از تایپ در سازنده
        </p>
      </div>
    );
  }
  return (
    <div className="border-2 border-brand-deep bg-surface shadow-hard">
      <div className="border-b-2 border-brand-deep bg-brand/10 px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-widest text-brand-deep">
        {rows.length} sandbox ingredient{rows.length === 1 ? "" : "s"} ·{" "}
        <span dir="rtl">{rows.length} ماده سندباکس</span> — no world, invisible to pickers
      </div>
      <div className="max-h-[34rem] overflow-y-auto">
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">Sandbox promotion queue</caption>
          <thead>
            <tr className="sticky top-0 border-b-2 border-ink bg-surface-dim text-left">
              <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Ingredient</th>
              <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Type</th>
              <th scope="col" className="hidden px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest sm:table-cell">Unit</th>
              <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Used in</th>
              <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((g) => (
              <tr key={g.id} className="border-b border-line last:border-b-0 hover:bg-cream/60">
                <td className="px-4 py-2.5">
                  <span dir="rtl" className="text-sm font-semibold">{g.nameFa}</span>
                  <span className="block font-mono text-[10px] text-ink-soft">{g.nameEn}</span>
                </td>
                <td className="px-4 py-2.5">
                  <span className="border-2 border-ink bg-surface-dim px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-widest text-ink-soft">
                    {g.type}
                  </span>
                </td>
                <td className="hidden px-4 py-2.5 font-mono text-xs text-ink-soft sm:table-cell">{g.unit ?? "—"}</td>
                <td className="px-4 py-2.5 font-mono text-xs">
                  {g.usageCount > 0 ? `${String(g.usageCount).padStart(2, "0")} rows` : "—"}
                </td>
                <td className="px-4 py-2.5">
                  <div className="flex gap-1">
                    <Button
                      variant="outline"
                      onClick={() => onPromote(g)}
                      disabled={busy === "edit"}
                      className="min-h-[30px] border-2 border-brand-deep bg-brand px-2 font-mono text-[10px] font-bold uppercase text-surface hover:bg-brand-deep"
                    >
                      Promote · <span dir="rtl">ارتقا</span>
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => onDelete(g)}
                      disabled={busy === "delete"}
                      className={cn(
                        "min-h-[30px] border-2 px-2 font-mono text-[10px] font-bold uppercase",
                        g.usageCount > 0 ? "border-brand-deep text-brand-deep" : "border-ink text-ink-soft",
                      )}
                    >
                      Delete · <span dir="rtl">حذف</span>
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** UI4 — the bulk draft (op fields, but required for the controlled bar). */
export type BulkBarDraft = Required<Pick<BulkOntologyOp, "verticalIds" | "groups" | "tagSlugs" | "overwrite">>;

/**
 * UI4 — the BULK EDIT bar (presentational; selection + state live in the
 * parent). Shown when ≥1 registry row is selected. The conservative write
 * policy is printed on the bar itself: worlds are ADDED, groups only FILL
 * blanks (overwrite is an explicit checkbox), tags only APPEND.
 */
export function BulkBar({
  count,
  verticals,
  draft,
  vocab,
  tagOptions,
  busy,
  onToggleVertical,
  onSetGroup,
  onToggleTag,
  onToggleOverwrite,
  onApply,
  onClear,
}: {
  count: number;
  verticals: VerticalOpt[];
  draft: BulkBarDraft;
  /** world → its builder-group palette (only worlds that have one) */
  vocab: Record<string, string[]>;
  tagOptions: TagOpt[];
  busy: boolean;
  onToggleVertical: (id: string) => void;
  onSetGroup: (verticalId: string, group: string) => void;
  onToggleTag: (slug: string) => void;
  onToggleOverwrite: () => void;
  onApply: () => void;
  onClear: () => void;
}) {
  const empty = isBulkOpEmpty(draft);
  return (
    <div className="border-2 border-brand-deep bg-surface shadow-hard" aria-label="Bulk edit">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b-2 border-brand-deep bg-brand/10 px-3 py-1.5">
        <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-brand-deep">
          {count} selected · <span dir="rtl">انتخاب‌شده</span>
        </span>
        <span className="font-mono text-[9px] uppercase tracking-wider text-ink-soft">
          add worlds · fill groups (overwrite opt-in) · append tags
        </span>
      </div>
      <div className="space-y-2 p-3">
        <div className="flex flex-wrap items-center gap-1">
          <span className="font-mono text-[9px] font-bold uppercase tracking-widest text-ink-soft">add world:</span>
          {verticals.map((v) => {
            const on = draft.verticalIds.includes(v.id);
            return (
              <button
                key={v.id}
                type="button"
                aria-pressed={on}
                onClick={() => onToggleVertical(v.id)}
                className={cn(
                  "pressable-sm min-h-[26px] border-2 px-1.5 font-mono text-[9px] font-bold uppercase tracking-wider",
                  on ? "border-ink bg-ink text-cream" : "border-line bg-surface text-ink-soft hover:border-ink hover:text-ink",
                )}
              >
                {v.id} · <span dir="rtl">{v.nameFa}</span>
              </button>
            );
          })}
        </div>

        {Object.keys(vocab).length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[9px] font-bold uppercase tracking-widest text-ink-soft">set group:</span>
            {Object.entries(vocab).map(([vid, tokens]) => (
              <span key={vid} className="flex items-center gap-1">
                <span className="font-mono text-[9px] uppercase tracking-wider text-ink-soft/70">{vid}</span>
                <Select value={draft.groups[vid] ?? ""} onValueChange={(g) => onSetGroup(vid, g)}>
                  <SelectTrigger aria-label={`group for ${vid}`} className="h-8 w-36 border-2 border-ink bg-cream font-mono text-[10px] uppercase">
                    <SelectValue placeholder="—" />
                  </SelectTrigger>
                  <SelectContent className="border-2 border-ink font-mono text-xs">
                    {tokens.map((t) => (
                      <SelectItem key={t} value={t}>{t}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </span>
            ))}
          </div>
        )}

        {tagOptions.length > 0 && (
          <div className="flex flex-wrap items-center gap-1">
            <span className="font-mono text-[9px] font-bold uppercase tracking-widest text-ink-soft">add tag:</span>
            {tagOptions.map((t) => {
              const on = draft.tagSlugs.includes(t.slug);
              return (
                <button
                  key={t.slug}
                  type="button"
                  aria-pressed={on}
                  onClick={() => onToggleTag(t.slug)}
                  title={`${t.group ?? ""} — ${t.nameFa}`}
                  className={cn(
                    "pressable-sm min-h-[24px] border-2 px-1.5 font-mono text-[9px] font-bold uppercase tracking-wider",
                    on ? "border-brand-deep bg-brand text-cream" : "border-line bg-surface text-ink-soft hover:border-ink hover:text-ink",
                  )}
                >
                  {t.slug}
                </button>
              );
            })}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 border-t-2 border-line pt-2">
          <label className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-ink-soft">
            <input
              type="checkbox"
              checked={draft.overwrite}
              onChange={onToggleOverwrite}
              className="h-4 w-4 accent-[var(--color-brand)]"
            />
            overwrite existing groups
          </label>
          <Button
            type="button"
            onClick={onApply}
            disabled={empty || busy}
            className="min-h-[32px] border-2 border-ink bg-brand font-mono text-[10px] font-bold uppercase tracking-widest text-surface shadow-hard-sm hover:bg-brand-deep disabled:opacity-50"
          >
            Apply to {count}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={onClear}
            className="min-h-[32px] border-2 border-ink bg-surface font-mono text-[10px] font-bold uppercase tracking-widest"
          >
            Clear
          </Button>
        </div>
      </div>
    </div>
  );
}

/**
 * INGREDIENTS manager (R4b-2) — registry editor for the Bread Builder.
 *
 * IS_FLOUR / IS_WATER DERIVATION (owner-confirmed): type === "flour" →
 * is_flour, type === "water" → is_water. One source of truth — the registry
 * type — shared by this manager AND the Bread Builder; they cannot drift.
 *
 * CANONICAL FACTOR REFERENCE (display-only, per owner spec): water 1.00 ·
 * milk 0.87 · yogurt 0.85 · egg 0.75. The REAL values are the rows below —
 * this is where milk gets its 0.87. No logic reads the reference line.
 */
export function IngredientsClient() {
  const { toast } = useToast();
  const [rows, setRows] = useState<IngredientRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<EditDraft | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [newIng, setNewIng] = useState({ nameFa: "", nameEn: "", type: "flour", waterFactor: "1.0", unit: "g" });
  const [busy, setBusy] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<IngredientRow | null>(null);
  /* UI2 — the promotion queue: a sandbox row (no vertical) promoted through
   * the SAME dialog as an edit; promoting tracks the mode for the title and
   * the toast. confirmSave is the "affects N recipes" second chance. */
  const [tab, setTab] = useState<"registry" | "queue">("registry");
  const [promoting, setPromoting] = useState(false);
  const [confirmSave, setConfirmSave] = useState<EditDraft | null>(null);
  /* UI4 — bulk edit: multi-select over the registry rows + the draft op the
   * bulk bar edits. Selection is cleared after every applied batch. */
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulk, setBulk] = useState<BulkBarDraft>({ verticalIds: [], groups: {}, tagSlugs: [], overwrite: false });
  const [bulkConfirmOpen, setBulkConfirmOpen] = useState(false);
  /* ONT1 — registry options for the ontology fields (verticals, allergens) */
  const [verticals, setVerticals] = useState<VerticalOpt[]>([]);
  const [allergenTags, setAllergenTags] = useState<TagOpt[]>([]);
  /* R2a — every facet tag (slug→group map for the secondary filter) */
  const [allTags, setAllTags] = useState<TagOpt[]>([]);
  /* UI2 — dietary chips (the allergen group already renders; the promotion
   * dialog asks for both) */
  const dietaryTags = useMemo(() => allTags.filter((t) => t.group === "dietary"), [allTags]);
  const dietarySlugs = useMemo(() => new Set(dietaryTags.map((t) => t.slug)), [dietaryTags]);

  /* R2a — shareable filters ride the URL (?vertical=bakery&tag=gluten) */
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const vertical = searchParams.get("vertical") ?? "all";
  const tagFilter = searchParams.get("tag") ?? "";
  function setFilter(key: "vertical" | "tag", value: string) {
    const next = new URLSearchParams(searchParams.toString());
    if (!value || value === "all") next.delete(key);
    else next.set(key, value);
    // switching worlds resets the tag narrowing (relevant tags differ)
    if (key === "vertical") next.delete("tag");
    router.replace(next.toString() ? `${pathname}?${next.toString()}` : pathname, { scroll: false });
  }

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/ingredients");
      const data = (await res.json()) as { ingredients?: IngredientRow[] };
      setRows(data.ingredients ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    fetch("/api/admin/registries")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        setVerticals((d.verticals ?? []) as VerticalOpt[]);
        setAllTags((d.tags ?? []) as TagOpt[]);
        setAllergenTags(((d.tags ?? []) as TagOpt[]).filter((t) => t.group === "allergen"));
      })
      .catch(() => undefined);
  }, [load]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!newIng.nameFa.trim()) return;
    setBusy("create");
    try {
      const res = await fetch("/api/admin/ingredients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nameFa: newIng.nameFa.trim(),
          nameEn: newIng.nameEn.trim() || undefined,
          type: newIng.type,
          waterFactor: toNumber(newIng.waterFactor),
          unit: newIng.unit.trim() || null,
        }),
      });
      if (res.status === 201) {
        toast({ title: "Ingredient created" });
        setCreateOpen(false);
        setNewIng({ nameFa: "", nameEn: "", type: "flour", waterFactor: "1.0", unit: "g" });
        await load();
      } else {
        toast({ title: "Create failed", variant: "destructive" });
      }
    } finally {
      setBusy(null);
    }
  }

  async function saveEdit(force = false) {
    if (!editing) return;
    // UI2 — an edit that touches a used ingredient changes every formula row
    // built on it (hydration math embeds waterFactor etc.). Ask once, loudly.
    if (!force && editing.usageCount > 0) {
      setConfirmSave(editing);
      return;
    }
    setBusy("edit");
    try {
      const res = await fetch(`/api/admin/ingredients/${editing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        // UI2 — one payload builder for edit and promote (pinned in tests)
        body: JSON.stringify(patchPayloadFromDraft(editing)),
      });
      if (res.ok) {
        toast({ title: promoting ? "Ingredient promoted — now visible to vertical pickers" : "Ingredient updated — recipes revalidating (hydration math)" });
        setEditing(null);
        setPromoting(false);
        setConfirmSave(null);
        await load();
      } else {
        const data = (await res.json().catch(() => ({}))) as { error?: string; field?: string };
        toast({
          title: "Update failed",
          description: data.field ? `Check field: ${data.field}` : undefined,
          variant: "destructive",
        });
      }
    } finally {
      setBusy(null);
    }
  }

  async function doDelete() {
    if (!pendingDelete) return;
    setBusy("delete");
    try {
      const res = await fetch(`/api/admin/ingredients/${pendingDelete.id}`, { method: "DELETE" });
      const data = (await res.json()) as { error?: string; usageCount?: number };
      if (res.ok) {
        toast({ title: `Ingredient deleted (${pendingDelete.nameEn})` });
        setPendingDelete(null);
        await load();
      } else if (data.error === "in_use") {
        toast({
          title: "Blocked — in use",
          description: `${pendingDelete.nameEn} appears in ${data.usageCount} formula rows. Detach it from those variations first.`,
          variant: "destructive",
        });
        setPendingDelete(null);
      } else {
        toast({ title: "Delete failed", variant: "destructive" });
      }
    } finally {
      setBusy(null);
    }
  }

  /* R2a — the honest visible set: ONE world's ingredients (+shared), then an
     optional facet-tag narrowing. Vertical relevance lives in the SAME pure
     filter the builder picker uses (single source of the rule). */
  const visibleRows = useMemo(() => {
    const mapped = rows.map((r) => ({ ...r, verticals: r.verticalIds }));
    if (vertical === "all") {
      return tagFilter ? mapped.filter((r) => r.tagSlugs.includes(tagFilter)) : mapped;
    }
    // the vertical universe for the SHARED interpretation: registry rows,
    // falling back to every connected id while they load
    const allVids = verticals.length ? verticals.map((v) => v.id) : [...new Set(rows.flatMap((r) => r.verticalIds))];
    let list =
      vertical === "shared"
        ? mapped.filter((r) => isSharedAcrossWorlds(r, allVids))
        : sortByRelevance(filterIngredientsForVertical(mapped, vertical), vertical);
    if (tagFilter) list = list.filter((r) => r.tagSlugs.includes(tagFilter));
    return list;
  }, [rows, vertical, tagFilter, verticals]);

  /* data-driven tag chips: only slugs actually present on the VISIBLE rows,
     grouped with the task's preferred groups first — no dead chips (honesty,
     and the group set narrows with the world the way the task asks). */
  const tagChips = useMemo(() => {
    const present = new Set(visibleRows.flatMap((r) => r.tagSlugs));
    const byGroup = new Map<string, TagOpt[]>();
    for (const t of allTags) {
      if (!t.group || !present.has(t.slug)) continue;
      byGroup.set(t.group, [...(byGroup.get(t.group) ?? []), t]);
    }
    const order = ["dietary", "allergen", "heritage", "occasion"];
    return [...byGroup.entries()]
      .sort((a, b) => {
        const ai = order.indexOf(a[0]);
        const bi = order.indexOf(b[0]);
        return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi);
      })
      .map(([group, tags]) => ({ group, tags }));
  }, [visibleRows, allTags]);

  const inputCls = "h-9 border-2 border-ink bg-cream font-mono text-xs";
  const labelCls = "font-mono text-[10px] uppercase tracking-wider text-ink-soft";

  /* UI2 — the promotion queue: sandbox rows only (needsMapping = no world).
   * A promoted row gains ≥1 vertical on save and leaves this list on the
   * reload that follows every successful PATCH. */
  const sandboxRows = useMemo(() => rows.filter(needsMapping), [rows]);

  /* UI4 — slug → tag group (the facet split the bulk tag op needs), the
   * group palette for the chosen worlds, and the selected-row helpers. */
  const groupBySlug = useMemo(
    () => new Map<string, string | null>(allTags.map((t) => [t.slug, t.group])),
    [allTags],
  );
  const bulkVocab = useMemo(
    () => bulkGroupsForSelectedVerticals(bulk.verticalIds, INGREDIENT_GROUP_VOCAB),
    [bulk.verticalIds],
  );
  /* bulk tags support the facet groups only (the PATCH accepts these two
   * arrays; other-group tags are preserved by SKIPPING those rows) */
  const bulkTagOptions = useMemo(
    () => allTags.filter((t) => t.group === "allergen" || t.group === "dietary"),
    [allTags],
  );

  const toggleSelected = useCallback((id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const allVisibleSelected = visibleRows.length > 0 && visibleRows.every((r) => selected.has(r.id));
  const toggleAllVisible = useCallback(() => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (visibleRows.every((r) => next.has(r.id))) {
        for (const r of visibleRows) next.delete(r.id);
      } else {
        for (const r of visibleRows) next.add(r.id);
      }
      return next;
    });
  }, [visibleRows]);

  function toggleBulkVertical(id: string) {
    setBulk((b) => ({
      ...b,
      verticalIds: toggleIn(b.verticalIds, id),
      // dropping a world drops its group choice too (no stale mapping)
      groups: b.verticalIds.includes(id)
        ? Object.fromEntries(Object.entries(b.groups).filter(([k]) => k !== id))
        : b.groups,
    }));
  }

  /**
   * UI4 — apply the bulk op to every selected row: one PATCH per row through
   * the SAME endpoint the editor uses (identical validation + revalidation).
   * Rows whose tag m2m cannot be touched without dropping non-facet tags are
   * reported (tagsSkipped), while their worlds/groups still apply.
   */
  async function applyBulk() {
    const targets = rows.filter((r) => selected.has(r.id));
    if (targets.length === 0) return;
    setBusy("bulk");
    let ok = 0;
    let failed = 0;
    let tagsSkipped = 0;
    try {
      for (const row of targets) {
        const result = applyBulkOntology(
          { verticalIds: row.verticalIds, defaultGroups: row.defaultGroupJson ?? {}, tagSlugs: row.tagSlugs },
          { verticalIds: bulk.verticalIds, groups: bulk.groups, tagSlugs: bulk.tagSlugs, overwrite: bulk.overwrite },
          INGREDIENT_GROUP_VOCAB,
          groupBySlug,
        );
        if (result.tagsSkipped) tagsSkipped += 1;
        const res = await fetch(`/api/admin/ingredients/${row.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(bulkPayloadFromResult(result)),
        });
        if (res.ok) ok += 1;
        else failed += 1;
      }
      const bits = [`${ok} updated`];
      if (failed) bits.push(`${failed} failed`);
      if (tagsSkipped) bits.push(`${tagsSkipped} kept tags (non-facet tags present)`);
      toast({
        title: `Bulk edit — ${bits.join(" · ")}`,
        description: tagsSkipped
          ? "Rows carrying non-facet tags were left tag-untouched (append-only); their worlds/groups still applied."
          : undefined,
        variant: failed ? "destructive" : undefined,
      });
      setSelected(new Set());
      setBulk({ verticalIds: [], groups: {}, tagSlugs: [], overwrite: false });
      setBulkConfirmOpen(false);
      await load();
    } finally {
      setBusy(null);
    }
  }

  /* density is the mass↔volume bridge — it only means something for a volume
   * unit, and one is REQUIRED to save in that case (G1: no invented density) */
  const densityRequired = editing?.unit === "ml";
  const densityMissing = densityRequired && editing?.density.trim() === "";

  return (
    <div className="space-y-4" dir="ltr">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-mono text-xl font-bold uppercase tracking-widest">Ingredients</h1>
          <p className="font-mono text-[11px] uppercase tracking-wider text-ink-soft">
            {String(tab === "queue" ? sandboxRows.length : visibleRows.length).padStart(2, "0")} shown · {String(rows.length).padStart(2, "0")} in registry · is_flour ≡ type=flour · is_water ≡ type=water
          </p>
        </div>
        <div className="flex items-center gap-2">
          {/* UI2 — the promotion queue; the badge count is sandbox rows */}
          <Tabs value={tab} onValueChange={(v) => setTab(v as "registry" | "queue")}>
            <TabsList className="border-2 border-ink bg-surface-dim p-0">
              <TabsTrigger value="registry" className="min-h-[36px] border-r-2 border-ink px-3 font-mono text-[10px] font-bold uppercase tracking-widest data-[state=active]:bg-ink data-[state=active]:text-cream">
                Registry
              </TabsTrigger>
              <TabsTrigger value="queue" className="relative min-h-[36px] px-3 font-mono text-[10px] font-bold uppercase tracking-widest data-[state=active]:bg-brand data-[state=active]:text-surface">
                Promotion queue · <span dir="rtl">صف ارتقا</span>
                {sandboxRows.length > 0 && (
                  <span className="ml-1.5 inline-flex min-w-[18px] items-center justify-center border border-surface bg-brand-deep px-1 font-mono text-[9px] text-surface">
                    {sandboxRows.length}
                  </span>
                )}
              </TabsTrigger>
            </TabsList>
          </Tabs>
          <Button onClick={() => setCreateOpen(true)} className="flex min-h-[40px] items-center gap-2 border-2 border-ink bg-brand font-mono text-[11px] font-bold uppercase tracking-wider text-surface shadow-hard-sm hover:bg-brand-deep">
            <Plus className="h-4 w-4" aria-hidden /> New ingredient
          </Button>
        </div>
      </div>

      <div className="border-2 border-line bg-surface-dim p-2 font-mono text-[10px] uppercase tracking-wider text-ink-soft">
        canonical water-factor reference (display only): water 1.00 · milk 0.87 · yogurt 0.85 · egg 0.75 — real values live in the rows below
      </div>

      {tab === "registry" && (
      <>
      {/* R2a — shareable vertical + facet filters (URL-backed) */}
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Filter ingredients by vertical">
          <span className="font-mono text-[9px] font-bold uppercase tracking-widest text-ink-soft">world:</span>
          {([
            { key: "all", label: <>ALL · <span dir="rtl">همه</span></> },
            ...verticals.map((v) => ({ key: v.id, label: <>{v.id} · <span dir="rtl">{v.nameFa}</span></> })),
            { key: "shared", label: <>shared · <span dir="rtl">مشترک</span></> },
          ] as const).map(({ key, label }) => (
            <button
              key={key}
              type="button"
              aria-pressed={vertical === key}
              onClick={() => setFilter("vertical", key)}
              className={cn(
                "pressable-sm min-h-[28px] border-2 px-2 font-mono text-[10px] font-bold uppercase tracking-widest",
                vertical === key ? "border-ink bg-ink text-cream" : "border-line bg-surface text-ink-soft hover:border-ink hover:text-ink",
              )}
            >
              {label}
            </button>
          ))}
        </div>
        {tagChips.length > 0 && (
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Filter ingredients by facet tag">
            <span className="font-mono text-[9px] font-bold uppercase tracking-widest text-ink-soft">tags:</span>
            {tagChips.map(({ group, tags }) => (
              <span key={group} className="flex flex-wrap items-center gap-1">
                <span className="font-mono text-[9px] uppercase tracking-widest text-ink-soft/70">{group}:</span>
                {tags.map((t) => (
                  <button
                    key={t.slug}
                    type="button"
                    aria-pressed={tagFilter === t.slug}
                    onClick={() => setFilter("tag", tagFilter === t.slug ? "" : t.slug)}
                    title={`${t.nameEn} — ${t.nameFa}`}
                    className={cn(
                      "pressable-sm min-h-[24px] border-2 px-1.5 font-mono text-[9px] font-bold uppercase tracking-wider",
                      tagFilter === t.slug ? "border-brand-deep bg-brand text-cream" : "border-line bg-surface text-ink-soft hover:border-ink hover:text-ink",
                    )}
                  >
                    {t.slug} · <span dir="rtl">{t.nameFa}</span>
                  </button>
                ))}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* UI4 — the bulk bar appears the moment ≥1 row is selected */}
      {selected.size > 0 && (
        <BulkBar
          count={selected.size}
          verticals={verticals}
          draft={bulk}
          vocab={bulkVocab}
          tagOptions={bulkTagOptions}
          busy={busy === "bulk"}
          onToggleVertical={toggleBulkVertical}
          onSetGroup={(vid, group) => setBulk((b) => ({ ...b, groups: { ...b.groups, [vid]: group } }))}
          onToggleTag={(slug) => setBulk((b) => ({ ...b, tagSlugs: toggleIn(b.tagSlugs, slug) }))}
          onToggleOverwrite={() => setBulk((b) => ({ ...b, overwrite: !b.overwrite }))}
          onApply={() => setBulkConfirmOpen(true)}
          onClear={() => {
            setSelected(new Set());
            setBulk({ verticalIds: [], groups: {}, tagSlugs: [], overwrite: false });
          }}
        />
      )}

      <div className="border-2 border-ink bg-surface shadow-hard">
        <div className="max-h-[34rem] overflow-y-auto">
          <table className="w-full border-collapse text-sm">
            <caption className="sr-only">Ingredient registry</caption>
            <thead>
              <tr className="sticky top-0 border-b-2 border-ink bg-surface-dim text-left">
                <th scope="col" className="w-8 px-3 py-2.5">
                  <input
                    type="checkbox"
                    aria-label="Select all visible ingredients"
                    checked={allVisibleSelected}
                    onChange={toggleAllVisible}
                    className="h-4 w-4 accent-[var(--color-brand)]"
                  />
                </th>
                <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Ingredient</th>
                <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Type</th>
                <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Water factor</th>
                <th scope="col" className="hidden px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest sm:table-cell">Unit</th>
                <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Used in</th>
                <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && <tr><td colSpan={7} className="px-4 py-6 text-center"><LoaderCircle className="mx-auto h-4 w-4 animate-spin text-ink-soft" aria-hidden /></td></tr>}
              {!loading && visibleRows.length === 0 && (
                <tr><td colSpan={7} className="px-4 py-6 text-center">
                  <Shapes className="mx-auto mb-2 h-6 w-6 text-ink-soft" aria-hidden />
                  <p className="font-mono text-xs text-ink-soft">
                    {rows.length === 0
                      ? "empty registry"
                      : `no ingredients match ${vertical !== "all" ? `world «${vertical}»` : ""}${tagFilter ? ` + tag «${tagFilter}»` : ""}`}
                  </p>
                  {rows.length > 0 && (
                    <button type="button" onClick={() => { setFilter("vertical", "all"); }} className="mt-2 border-2 border-ink bg-cream px-2 py-0.5 font-mono text-[10px] font-bold uppercase">
                      clear filters
                    </button>
                  )}
                </td></tr>
              )}
              {visibleRows.map((g) => (
                <tr key={g.id} className={cn("border-b border-line last:border-b-0 hover:bg-cream/60", selected.has(g.id) && "bg-brand/5")}>
                  <td className="w-8 px-3 py-2.5 align-top">
                    <input
                      type="checkbox"
                      aria-label={`Select ${g.id}`}
                      checked={selected.has(g.id)}
                      onChange={() => toggleSelected(g.id)}
                      className="h-4 w-4 accent-[var(--color-brand)]"
                    />
                  </td>
                  <td className="px-4 py-2.5">
                    <span dir="rtl" className="text-sm font-semibold">{g.nameFa}</span>
                    <span className="block font-mono text-[10px] text-ink-soft">{g.nameEn}</span>
                    {/* R2a — worlds at a glance (also what the picker filters on) */}
                    <span className="mt-0.5 flex flex-wrap gap-1">
                      {g.verticalIds.map((vid) => (
                        <span key={vid} className={cn("border px-1 font-mono text-[8px] font-bold uppercase tracking-wider", vertical === vid ? "border-ink bg-ink text-cream" : "border-line bg-cream text-ink-soft")}>
                          {vid}
                        </span>
                      ))}
                      {g.verticalIds.length === 0 && <span className="font-mono text-[8px] uppercase text-brand-deep">no world — invisible to vertical pickers</span>}
                    </span>
                  </td>
                  <td className="px-4 py-2.5">
                    <span className={cn("border-2 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-widest", g.type === "flour" ? "border-crust bg-crust/10 text-crust" : g.type === "water" ? "border-leaf-deep bg-leaf/10 text-leaf-deep" : "border-ink bg-surface-dim text-ink-soft")}>
                      {g.type}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 font-mono text-sm">{g.waterFactor.toFixed(2)}</td>
                  <td className="hidden px-4 py-2.5 font-mono text-xs text-ink-soft sm:table-cell">{g.unit ?? "—"}</td>
                  <td className="px-4 py-2.5 font-mono text-xs">{String(g.usageCount).padStart(2, "0")} rows</td>
                  <td className="px-4 py-2.5">
                    <div className="flex gap-1">
                      <Button variant="outline" onClick={() => { setPromoting(false); setEditing(toDraft(g, dietarySlugs)); }} className="min-h-[30px] border-2 border-ink bg-cream px-2 font-mono text-[10px] font-bold uppercase">edit</Button>
                      <Button variant="outline" onClick={() => setPendingDelete(g)} className={cn("min-h-[30px] border-2 px-2 font-mono text-[10px] font-bold uppercase", g.usageCount > 0 ? "border-brand-deep text-brand-deep" : "border-ink text-ink-soft")}>delete</Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      </>
      )}

      {tab === "queue" && (
        <PromotionQueue
          rows={sandboxRows}
          onPromote={(g) => { setPromoting(true); setEditing(toDraft(g, dietarySlugs)); }}
          onDelete={(g) => setPendingDelete(g)}
          busy={busy}
        />
      )}

      {/* UI4 — bulk confirm (the conservative policy is stated before it runs) */}
      <AlertDialog open={bulkConfirmOpen} onOpenChange={(o) => !o && setBulkConfirmOpen(false)}>
        <AlertDialogContent className="max-w-md border-2 border-ink bg-surface shadow-hard" dir="ltr">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-mono text-sm font-bold uppercase tracking-widest">
              Apply bulk edit? <span className="text-ink-soft">· {selected.size} rows</span>
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-1 font-mono text-xs text-ink-soft">
                <p>Worlds added (additive): <strong className="text-ink">{bulk.verticalIds.join(", ") || "—"}</strong></p>
                <p>
                  Groups filled:{" "}
                  <strong className="text-ink">
                    {Object.entries(bulk.groups).map(([v, g]) => `${v}:${g}`).join(", ") || "—"}
                  </strong>
                  {bulk.overwrite ? " (OVERWRITING existing entries)" : " (existing entries kept)"}
                </p>
                <p>Tags appended: <strong className="text-ink">{bulk.tagSlugs.join(", ") || "—"}</strong></p>
                <p className="text-[10px] uppercase tracking-wider">
                  append-only: tags are never removed; rows with non-facet tags keep their tags
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-2 border-ink bg-surface font-mono text-xs font-bold uppercase tracking-wider">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void applyBulk();
              }}
              disabled={busy === "bulk"}
              className="border-2 border-ink bg-brand font-mono text-xs font-bold uppercase tracking-wider text-surface hover:bg-brand-deep"
            >
              {busy === "bulk" ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : "Apply"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* edit dialog — ONT1: base fields + master-ingredient ontology (also
          the UI2 PROMOTION dialog: a sandbox row promotes by gaining a
          world through the same form and the same PATCH) */}
      <AlertDialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <AlertDialogContent className="max-w-lg border-2 border-ink bg-surface shadow-hard" dir="ltr">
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
                    <Input dir="rtl" value={editing?.nameFa ?? ""} onChange={(e) => setEditing((x) => (x ? { ...x, nameFa: e.target.value } : x))} className="h-9 border-2 border-ink bg-cream text-right" />
                  </div>
                  <div className="space-y-1">
                    <Label className={labelCls}>English name</Label>
                    <Input value={editing?.nameEn ?? ""} onChange={(e) => setEditing((x) => (x ? { ...x, nameEn: e.target.value } : x))} className="h-9 border-2 border-ink bg-cream font-mono" />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div className="space-y-1">
                    <Label className={labelCls}>type</Label>
                    <Select value={editing?.type ?? "flour"} onValueChange={(v) => setEditing((x) => (x ? { ...x, type: v } : x))}>
                      <SelectTrigger aria-label="ingredient type" className={cn(inputCls, "w-full")}><SelectValue /></SelectTrigger>
                      <SelectContent className="border-2 border-ink font-mono text-xs">
                        {TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className={labelCls}>water factor</Label>
                    <Input inputMode="decimal" value={String(editing?.waterFactor ?? 1)} onChange={(e) => setEditing((x) => (x ? { ...x, waterFactor: toNumber(e.target.value) } : x))} className={cn(inputCls, "text-right")} />
                  </div>
                  <div className="space-y-1">
                    <Label className={labelCls}>unit</Label>
                    <Input value={editing?.unit ?? ""} onChange={(e) => setEditing((x) => (x ? { ...x, unit: e.target.value || null } : x))} className={cn(inputCls)} />
                  </div>
                </div>

                {/* ONT1 — ontology: density / barcode / ontology id (G9).
                    UI2 — density is the mass↔volume bridge: it is REQUIRED
                    for a volume unit (G1: never invented) and otherwise not
                    shown — but a stored value survives a save untouched. */}
                <div className="grid grid-cols-3 gap-2 border-t-2 border-line pt-2">
                  <div className="space-y-1">
                    <Label className={cn(labelCls, densityRequired && "text-brand-deep")}>
                      density (g/ml){densityRequired ? " · required" : ""}
                    </Label>
                    {densityRequired ? (
                      <>
                        <Input inputMode="decimal" type="number" step="0.01" min="0" placeholder="1.00" dir="ltr" value={editing?.density ?? ""} onChange={(e) => setEditing((x) => (x ? { ...x, density: e.target.value } : x))} className={cn(inputCls, "text-right", densityMissing && "border-brand-deep")} />
                        {densityMissing && <p className="font-mono text-[8px] text-brand-deep">a volume unit needs a density</p>}
                      </>
                    ) : (
                      <p className="flex h-9 items-center font-mono text-[8px] text-ink-soft/60">hidden — set unit=ml</p>
                    )}
                  </div>
                  <div className="space-y-1">
                    <Label className={labelCls}>gtin</Label>
                    <Input value={editing?.gtin ?? ""} placeholder="8–14 digits" dir="ltr" onChange={(e) => setEditing((x) => (x ? { ...x, gtin: e.target.value.replace(/[^\d]/g, "") } : x))} className={cn(inputCls, "font-mono")} />
                  </div>
                  <div className="space-y-1">
                    <Label className={labelCls}>foodon id</Label>
                    <Input value={editing?.foodonId ?? ""} placeholder="FOODON:0000000 — curated later" dir="ltr" onChange={(e) => setEditing((x) => (x ? { ...x, foodonId: e.target.value } : x))} className={cn(inputCls, "font-mono")} />
                  </div>
                </div>

                {/* ONT1 — vertical worlds (multi-select chips) */}
                <div className="space-y-1 border-t-2 border-line pt-2">
                  <Label className={labelCls}>verticals</Label>
                  <div className="flex flex-wrap gap-1">
                    {verticals.map((v) => {
                      const on = editing?.verticalIds.includes(v.id) ?? false;
                      return (
                        <button key={v.id} type="button" aria-pressed={on}
                          onClick={() => setEditing((x) => (x ? { ...x, verticalIds: toggleIn(x.verticalIds, v.id) } : x))}
                          className={cn("pressable-sm border-2 px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest", on ? "border-ink bg-ink text-cream" : "border-ink bg-cream text-ink-soft")}>
                          {v.id}
                        </button>
                      );
                    })}
                    {verticals.length === 0 && <span className="text-[10px] text-ink-soft">registry loading…</span>}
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
                          <Select value={editing!.defaultGroups[vid] ?? ""} onValueChange={(val) => setEditing((x) => (x ? { ...x, defaultGroups: { ...x.defaultGroups, [vid]: val } } : x))}>
                            <SelectTrigger aria-label={`default group for ${vid}`} className={cn(inputCls, "w-full")}><SelectValue placeholder="— none —" /></SelectTrigger>
                            <SelectContent className="border-2 border-ink font-mono text-xs">
                              {vocab.map((grp) => <SelectItem key={grp} value={grp}>{grp}</SelectItem>)}
                            </SelectContent>
                          </Select>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* ONT1 — EU-14 allergens (from the allergen tag group) */}
                <div className="space-y-1 border-t-2 border-line pt-2">
                  <Label className={labelCls}>allergens · EU-14</Label>
                  <div className="flex flex-wrap gap-1">
                    {allergenTags.map((t) => {
                      const on = editing?.allergenTagSlugs.includes(t.slug) ?? false;
                      return (
                        <button key={t.slug} type="button" aria-pressed={on} title={t.nameFa}
                          onClick={() => setEditing((x) => (x ? { ...x, allergenTagSlugs: toggleIn(x.allergenTagSlugs, t.slug) } : x))}
                          className={cn("pressable-sm border-2 px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest", on ? "border-brand-deep bg-brand text-cream" : "border-ink bg-cream text-ink-soft")}>
                          {t.slug}
                        </button>
                      );
                    })}
                    {allergenTags.length === 0 && <span className="text-[10px] text-ink-soft">no allergen tags loaded</span>}
                  </div>
                </div>

                {/* UI2 — dietary facet (vegan / gluten-free …), merged with the
                    allergens into the one tag relation server-side */}
                {dietaryTags.length > 0 && (
                  <div className="space-y-1 border-t-2 border-line pt-2">
                    <Label className={labelCls}>dietary</Label>
                    <div className="flex flex-wrap gap-1">
                      {dietaryTags.map((t) => {
                        const on = editing?.dietaryTagSlugs.includes(t.slug) ?? false;
                        return (
                          <button key={t.slug} type="button" aria-pressed={on} title={t.nameFa}
                            onClick={() => setEditing((x) => (x ? { ...x, dietaryTagSlugs: toggleIn(x.dietaryTagSlugs, t.slug) } : x))}
                            className={cn("pressable-sm border-2 px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest", on ? "border-leaf-deep bg-leaf/20 text-leaf-deep" : "border-ink bg-cream text-ink-soft")}>
                            {t.slug}
                          </button>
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
                          onChange={(e) => setEditing((x) => (x ? { ...x, [key]: e.target.value } : x))}
                          className={cn(inputCls, "h-8 text-right")}
                        />
                      </div>
                    ))}
                  </div>
                  <p className="font-mono text-[8px] text-ink-soft/60">fill later is fine — empty means unknown, not zero</p>
                </div>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-2 border-ink bg-surface font-mono text-xs uppercase">Cancel · <span dir="rtl">لغو</span></AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => { e.preventDefault(); void saveEdit(); }}
              disabled={busy === "edit" || densityMissing}
              className="border-2 border-ink bg-brand font-mono text-xs uppercase text-surface disabled:opacity-50"
            >
              {busy === "edit" ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : "Save · ذخیره"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* create dialog */}
      <AlertDialog open={createOpen} onOpenChange={setCreateOpen}>
        <AlertDialogContent className="max-w-sm border-2 border-ink bg-surface shadow-hard" dir="ltr">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-mono text-sm font-bold uppercase tracking-widest">New ingredient</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <form onSubmit={create} className="space-y-2 font-mono text-xs" aria-label="create ingredient">
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label className={labelCls}>نام فارسی *</Label>
                    <Input dir="rtl" value={newIng.nameFa} onChange={(e) => setNewIng((x) => ({ ...x, nameFa: e.target.value }))} required className="h-9 border-2 border-ink bg-cream text-right" />
                  </div>
                  <div className="space-y-1">
                    <Label className={labelCls}>English name</Label>
                    <Input value={newIng.nameEn} onChange={(e) => setNewIng((x) => ({ ...x, nameEn: e.target.value }))} className="h-9 border-2 border-ink bg-cream font-mono" />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div className="space-y-1">
                    <Label className={labelCls}>type</Label>
                    <Select value={newIng.type} onValueChange={(v) => setNewIng((x) => ({ ...x, type: v }))}>
                      <SelectTrigger aria-label="new ingredient type" className={cn(inputCls, "w-full")}><SelectValue /></SelectTrigger>
                      <SelectContent className="border-2 border-ink font-mono text-xs">
                        {TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className={labelCls}>water factor</Label>
                    <Input inputMode="decimal" value={newIng.waterFactor} onChange={(e) => setNewIng((x) => ({ ...x, waterFactor: e.target.value }))} className={cn(inputCls, "text-right")} />
                  </div>
                  <div className="space-y-1">
                    <Label className={labelCls}>unit</Label>
                    <Input value={newIng.unit} onChange={(e) => setNewIng((x) => ({ ...x, unit: e.target.value }))} className={cn(inputCls)} />
                  </div>
                </div>
              </form>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-2 border-ink bg-surface font-mono text-xs uppercase">Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); void create(e as unknown as React.FormEvent); }} disabled={busy === "create" || !newIng.nameFa.trim()} className="border-2 border-ink bg-brand font-mono text-xs uppercase text-surface">
              {busy === "create" ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : "Create"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* delete confirm — UI2: an unused sandbox row deletes cleanly; a used
          row is blocked server-side (the button still explains why) */}
      <AlertDialog open={!!pendingDelete} onOpenChange={(o) => !o && setPendingDelete(null)}>
        <AlertDialogContent className="max-w-sm border-2 border-ink bg-surface shadow-hard" dir="ltr">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-mono text-sm font-bold uppercase tracking-widest">Delete ingredient?</AlertDialogTitle>
            <AlertDialogDescription className="font-mono text-xs leading-relaxed text-ink-soft">
              {pendingDelete && pendingDelete.usageCount === 0 && (
                <span>
                  <strong className="text-ink">{pendingDelete.nameEn}</strong> is not used in any recipe. Delete? ·{" "}
                  <span dir="rtl">این ماده در هیچ دستوری استفاده نشده. حذف شود؟</span>
                </span>
              )}
              {pendingDelete && pendingDelete.usageCount > 0 && (
                <>
                  {pendingDelete.nameEn} ({pendingDelete.type}, factor {pendingDelete.waterFactor.toFixed(2)}) — used in{" "}
                  <strong className="text-ink">{pendingDelete.usageCount} formula rows</strong>. Deletion is blocked while in use.
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-2 border-ink bg-surface font-mono text-xs uppercase shadow-hard-sm">Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); void doDelete(); }} disabled={busy === "delete"} className="border-2 border-ink bg-brand font-mono text-xs uppercase text-surface">Delete · <span dir="rtl">حذف</span></AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* UI2 — the second chance: saving an ingredient that formulas are built
          on changes every one of them (hydration math embeds its factors) */}
      <AlertDialog open={!!confirmSave} onOpenChange={(o) => !o && setConfirmSave(null)}>
        <AlertDialogContent className="max-w-sm border-2 border-brand-deep bg-surface shadow-hard" dir="ltr">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-mono text-sm font-bold uppercase tracking-widest text-brand-deep">Used in {confirmSave?.usageCount} recipes</AlertDialogTitle>
            <AlertDialogDescription className="font-mono text-xs leading-relaxed text-ink-soft">
              {confirmSave && (
                <span>
                  <strong className="text-ink">{confirmSave.nameEn}</strong> is used in{" "}
                  <strong className="text-ink">{confirmSave.usageCount} formula row{confirmSave.usageCount === 1 ? "" : "s"}</strong>.
                  Changes will affect all of them. Continue? ·{" "}
                  <span dir="rtl">تغییرات روی همه آن‌ها اعمال می‌شود. ادامه؟</span>
                </span>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-2 border-ink bg-surface font-mono text-xs uppercase shadow-hard-sm">Cancel · <span dir="rtl">لغو</span></AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => { e.preventDefault(); void saveEdit(true); }}
              disabled={busy === "edit"}
              className="border-2 border-brand-deep bg-brand font-mono text-xs uppercase text-surface"
            >
              {busy === "edit" ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : "Continue · ادامه"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
