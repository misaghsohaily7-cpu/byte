"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { LoaderCircle, Plus, Shapes } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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

type IngredientRow = {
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
type EditDraft = {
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
  defaultGroups: Record<string, string>;
};

function toDraft(g: IngredientRow): EditDraft {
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
    defaultGroups: { ...(g.defaultGroupJson ?? {}) },
  };
}

const toggleIn = (arr: string[], v: string): string[] =>
  arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v];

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
  /* ONT1 — registry options for the ontology fields (verticals, allergens) */
  const [verticals, setVerticals] = useState<VerticalOpt[]>([]);
  const [allergenTags, setAllergenTags] = useState<TagOpt[]>([]);
  /* R2a — every facet tag (slug→group map for the secondary filter) */
  const [allTags, setAllTags] = useState<TagOpt[]>([]);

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

  async function saveEdit() {
    if (!editing) return;
    setBusy("edit");
    try {
      const res = await fetch(`/api/admin/ingredients/${editing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nameFa: editing.nameFa.trim(),
          nameEn: editing.nameEn.trim(),
          type: editing.type,
          waterFactor: editing.waterFactor,
          unit: editing.unit,
          // ONT1 — ontology slice ("" → null clears the column; refs pruned
          // registry-side against verticals/allergen group/vocabulary)
          foodonId: editing.foodonId.trim() || null,
          gtin: editing.gtin.trim() || null,
          densityGperMl: editing.density.trim() === "" ? null : Number(editing.density),
          verticalIds: editing.verticalIds,
          allergenTagSlugs: editing.allergenTagSlugs,
          defaultGroupJson: editing.defaultGroups,
        }),
      });
      if (res.ok) {
        toast({ title: "Ingredient updated — recipes revalidating (hydration math)" });
        setEditing(null);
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

  return (
    <div className="space-y-4" dir="ltr">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-mono text-xl font-bold uppercase tracking-widest">Ingredients</h1>
          <p className="font-mono text-[11px] uppercase tracking-wider text-ink-soft">
            {String(visibleRows.length).padStart(2, "0")} shown · {String(rows.length).padStart(2, "0")} in registry · is_flour ≡ type=flour · is_water ≡ type=water
          </p>
        </div>
        <Button onClick={() => setCreateOpen(true)} className="flex min-h-[40px] items-center gap-2 border-2 border-ink bg-brand font-mono text-[11px] font-bold uppercase tracking-wider text-surface shadow-hard-sm hover:bg-brand-deep">
          <Plus className="h-4 w-4" aria-hidden /> New ingredient
        </Button>
      </div>

      <div className="border-2 border-line bg-surface-dim p-2 font-mono text-[10px] uppercase tracking-wider text-ink-soft">
        canonical water-factor reference (display only): water 1.00 · milk 0.87 · yogurt 0.85 · egg 0.75 — real values live in the rows below
      </div>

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

      <div className="border-2 border-ink bg-surface shadow-hard">
        <div className="max-h-[34rem] overflow-y-auto">
          <table className="w-full border-collapse text-sm">
            <caption className="sr-only">Ingredient registry</caption>
            <thead>
              <tr className="sticky top-0 border-b-2 border-ink bg-surface-dim text-left">
                <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Ingredient</th>
                <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Type</th>
                <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Water factor</th>
                <th scope="col" className="hidden px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest sm:table-cell">Unit</th>
                <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Used in</th>
                <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && <tr><td colSpan={6} className="px-4 py-6 text-center"><LoaderCircle className="mx-auto h-4 w-4 animate-spin text-ink-soft" aria-hidden /></td></tr>}
              {!loading && visibleRows.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-6 text-center">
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
                <tr key={g.id} className="border-b border-line last:border-b-0 hover:bg-cream/60">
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
                      <Button variant="outline" onClick={() => setEditing(toDraft(g))} className="min-h-[30px] border-2 border-ink bg-cream px-2 font-mono text-[10px] font-bold uppercase">edit</Button>
                      <Button variant="outline" onClick={() => setPendingDelete(g)} className={cn("min-h-[30px] border-2 px-2 font-mono text-[10px] font-bold uppercase", g.usageCount > 0 ? "border-brand-deep text-brand-deep" : "border-ink text-ink-soft")}>delete</Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* edit dialog — ONT1: base fields + master-ingredient ontology */}
      <AlertDialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <AlertDialogContent className="max-w-lg border-2 border-ink bg-surface shadow-hard" dir="ltr">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-mono text-sm font-bold uppercase tracking-widest">
              Edit ingredient <span className="text-ink-soft">· {editing?.id}</span>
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

                {/* ONT1 — ontology: density / barcode / ontology id (G9) */}
                <div className="grid grid-cols-3 gap-2 border-t-2 border-line pt-2">
                  <div className="space-y-1">
                    <Label className={labelCls}>density (g/ml)</Label>
                    <Input inputMode="decimal" type="number" step="0.01" min="0" placeholder="1.00" dir="ltr" value={editing?.density ?? ""} onChange={(e) => setEditing((x) => (x ? { ...x, density: e.target.value } : x))} className={cn(inputCls, "text-right")} />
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
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-2 border-ink bg-surface font-mono text-xs uppercase">Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); void saveEdit(); }} disabled={busy === "edit"} className="border-2 border-ink bg-brand font-mono text-xs uppercase text-surface">
              {busy === "edit" ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : "Save"}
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

      {/* delete confirm */}
      <AlertDialog open={!!pendingDelete} onOpenChange={(o) => !o && setPendingDelete(null)}>
        <AlertDialogContent className="max-w-sm border-2 border-ink bg-surface shadow-hard" dir="ltr">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-mono text-sm font-bold uppercase tracking-widest">Delete ingredient?</AlertDialogTitle>
            <AlertDialogDescription className="font-mono text-xs leading-relaxed text-ink-soft">
              {pendingDelete && (
                <>
                  {pendingDelete.nameEn} ({pendingDelete.type}, factor {pendingDelete.waterFactor.toFixed(2)}) — used in{" "}
                  <strong className="text-ink">{pendingDelete.usageCount} formula rows</strong>. Deletion is blocked while in use.
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-2 border-ink bg-surface font-mono text-xs uppercase shadow-hard-sm">Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); void doDelete(); }} disabled={busy === "delete"} className="border-2 border-ink bg-brand font-mono text-xs uppercase text-surface">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
