"use client";

/**
 * ingredients-client.tsx — INGREDIENTS manager shell (R4b-2; split into
 * focused components in Rail 10):
 *
 *   ingredient-shared.ts     row/draft shapes + the PATCH payload builder
 *   ingredient-table.tsx     the REGISTRY table (R2a)
 *   promotion-queue.tsx      the UI2 sandbox queue
 *   ingredient-dialog.tsx    the create + shared edit/promote dialogs
 *   bulk-bar.tsx             the UI4 bulk edit bar
 *
 * This file owns state: rows, selection, dialogs, URL-backed filters, and
 * the fetch round-trips (load/create/save/delete/bulk-apply).
 *
 * IS_FLOUR / IS_WATER DERIVATION (owner-confirmed): type === "flour" →
 * is_flour, type === "water" → is_water. One source of truth — the registry
 * type — shared by this manager AND the Bread Builder; they cannot drift.
 *
 * A water factor is an approximate water-content adjustment used only in
 * bakery dough hydration for ingredients assigned to the LIQUIDS group.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Download, LoaderCircle, Plus } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Surface } from "@/components/ui/surface";
import { exportToCsv } from "@/lib/admin/csv-export";
import { INGREDIENT_CSV_HEADERS, ingredientCsvRows } from "@/lib/admin/csv-rows";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import { AdminErrorCard, AdminFilterBar, AdminPageHeader } from "@/components/admin/admin-ui";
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
} from "@/lib/admin/bulk-edit";

import { IngredientTable } from "./ingredient-table";
import { PromotionQueue } from "./promotion-queue";
import { IngredientCreateDialog, IngredientEditDialog } from "./ingredient-dialog";
import { UsagePreview } from "@/components/admin/ingredient-usage-list";
import { BulkBar } from "./bulk-bar";
import { AdminListPagination, sliceAdminPage } from "@/components/admin/admin-list-pagination";
import { useAdminLang } from "@/lib/admin/use-admin-lang";
import { useIngredientUsage } from "./use-ingredient-usage";
import {
  createPayloadFromState,
  EMPTY_CREATE,
  needsMapping,
  patchPayloadFromDraft,
  toggleIn,
  toDraft,
} from "./ingredient-shared";

/* back-compat surface (Rail 10 split): tests and rail-9 integration tests
 * import these names from ./ingredients-client — keep them resolvable here. */
export { needsMapping, patchPayloadFromDraft, usesDoughWaterFactor } from "./ingredient-shared";
export { PromotionQueue } from "./promotion-queue";
export { BulkBar } from "./bulk-bar";
export type { IngredientRow, EditDraft, BulkBarDraft } from "./ingredient-shared";

import type { BulkBarDraft, CreateFormState, EditDraft, IngredientRow, TagOpt, VerticalOpt } from "./ingredient-shared";

const bulkEmptyDraftLocal = (): BulkBarDraft => ({ verticalIds: [], groups: {}, tagSlugs: [], overwrite: false });
const bulkEmptyCreateLocal = (): CreateFormState => ({ ...EMPTY_CREATE });

function normalizeIngredientSearch(value: string): string {
  return value
    .normalize("NFKC")
    .toLocaleLowerCase()
    .replace(/\u064a/g, "ی")
    .replace(/\u0643/g, "ک")
    .trim();
}

export function IngredientsClient() {
  const { toast } = useToast();
  const { dir, isFa, text, num } = useAdminLang();
  const [rows, setRows] = useState<IngredientRow[]>([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editing, setEditing] = useState<EditDraft | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [newIng, setNewIng] = useState<CreateFormState>(bulkEmptyCreateLocal());
  const [busy, setBusy] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<IngredientRow | null>(null);
  const [mergeSource, setMergeSource] = useState<IngredientRow | null>(null);
  const [mergeTargetId, setMergeTargetId] = useState("");
  const [mergeQuery, setMergeQuery] = useState("");
  /* UI2 — the promotion queue: a sandbox row (no vertical) promoted through
   * the SAME dialog as an edit; promoting tracks the mode for the title and
   * the toast. confirmSave is the "affects N recipes" second chance. */
  const [tab, setTab] = useState<"registry" | "queue">("registry");
  const [promoting, setPromoting] = useState(false);
  const [confirmSave, setConfirmSave] = useState<EditDraft | null>(null);
  /* Rail E7 — one usage fetch for whichever ingredient dialog is open (edit,
   * save-confirm, or delete-confirm); null closes it without a request. */
  const usage = useIngredientUsage(editing?.id ?? confirmSave?.id ?? pendingDelete?.id ?? null);
  /* UI4 — bulk edit: multi-select over the registry rows + the draft op the
   * bulk bar edits. Selection is cleared after every applied batch. */
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulk, setBulk] = useState<BulkBarDraft>(bulkEmptyDraftLocal());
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
  const typeFilter = searchParams.get("type") ?? "all";
  const query = searchParams.get("q") ?? "";
  const missingUnitOnly = searchParams.get("unit") === "missing";
  function setFilter(key: "vertical" | "tag" | "type" | "q" | "unit", value: string) {
    setPage(1);
    const next = new URLSearchParams(searchParams.toString());
    if (!value || value === "all" || (key === "unit" && value !== "missing")) next.delete(key);
    else next.set(key, value);
    // switching worlds resets the tag narrowing (relevant tags differ)
    if (key === "vertical") next.delete("tag");
    router.replace(next.toString() ? `${pathname}?${next.toString()}` : pathname, { scroll: false });
  }
  function clearFilters() {
    setPage(1);
    const next = new URLSearchParams(searchParams.toString());
    for (const key of ["vertical", "tag", "type", "q", "unit"]) next.delete(key);
    router.replace(next.toString() ? `${pathname}?${next.toString()}` : pathname, { scroll: false });
  }

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/ingredients");
      if (!res.ok) throw new Error(`Failed to load ingredients (${res.status})`);
      const data = (await res.json()) as { ingredients?: IngredientRow[] };
      setLoadError(null);
      setRows(data.ingredients ?? []);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Failed to load ingredients");
    } finally {
      setLoading(false);
    }
  }, []);

  function retryLoad() {
    setLoading(true);
    setLoadError(null);
    void load();
  }

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/admin/ingredients", { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(`Failed to load ingredients (${res.status})`);
        return (await res.json()) as { ingredients?: IngredientRow[] };
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        setLoadError(null);
        setRows(data.ingredients ?? []);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setLoadError(err instanceof Error ? err.message : "Failed to load ingredients");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    fetch("/api/admin/registries", { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (controller.signal.aborted || !d) return;
        setVerticals((d.verticals ?? []) as VerticalOpt[]);
        setAllTags((d.tags ?? []) as TagOpt[]);
        setAllergenTags(((d.tags ?? []) as TagOpt[]).filter((t) => t.group === "allergen"));
      })
      .catch(() => undefined);
    return () => {
      controller.abort();
    };
  }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!newIng.nameFa.trim()) return;
    setBusy("create");
    try {
      const res = await fetch("/api/admin/ingredients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(createPayloadFromState(newIng)),
      });
      if (res.status === 201) {
        toast({ title: "Ingredient created" });
        setCreateOpen(false);
        setNewIng(bulkEmptyCreateLocal());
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
  const typeOptions = useMemo(
    () => [...new Set(rows.map((r) => r.type.trim().toLowerCase()).filter(Boolean))].sort(),
    [rows],
  );
  const missingUnitCount = useMemo(() => rows.filter((r) => !r.unit?.trim()).length, [rows]);
  const mappedRows = useMemo(
    () => rows.map((r) => ({ ...r, verticals: r.verticalIds })),
    [rows],
  );
  const searchHaystackById = useMemo(
    () => new Map(rows.map((r) => [r.id, normalizeIngredientSearch(`${r.id} ${r.nameFa} ${r.nameEn}`)])),
    [rows],
  );
  const visibleRows = useMemo(() => {
    let list = mappedRows;
    if (vertical !== "all") {
      // the vertical universe for the SHARED interpretation: registry rows,
      // falling back to every connected id while they load
      const allVids = verticals.length ? verticals.map((v) => v.id) : [...new Set(rows.flatMap((r) => r.verticalIds))];
      list = vertical === "shared"
        ? mappedRows.filter((r) => isSharedAcrossWorlds(r, allVids))
        : sortByRelevance(filterIngredientsForVertical(mappedRows, vertical), vertical);
    }
    if (tagFilter) list = list.filter((r) => r.tagSlugs.includes(tagFilter));
    if (typeFilter !== "all") list = list.filter((r) => r.type.trim().toLowerCase() === typeFilter);
    if (missingUnitOnly) list = list.filter((r) => !r.unit?.trim());
    const needle = normalizeIngredientSearch(query);
    if (needle) {
      list = list.filter((r) => (searchHaystackById.get(r.id) ?? "").includes(needle));
    }
    return list;
  }, [mappedRows, rows, searchHaystackById, vertical, tagFilter, typeFilter, query, missingUnitOnly, verticals]);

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

  /* UI2 — the promotion queue: sandbox rows only (needsMapping = no world).
   * A promoted row gains ≥1 vertical on save and leaves this list on the
   * reload that follows every successful PATCH. */
  const sandboxRows = useMemo(() => rows.filter(needsMapping), [rows]);
  const safePage = Math.min(page, Math.max(1, Math.ceil(visibleRows.length / pageSize)));
  const pageRows = useMemo(() => sliceAdminPage(visibleRows, safePage, pageSize), [visibleRows, safePage, pageSize]);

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

  const allVisibleSelected = pageRows.length > 0 && pageRows.every((r) => selected.has(r.id));
  const toggleAllVisible = useCallback(() => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (pageRows.every((r) => next.has(r.id))) {
        for (const r of pageRows) next.delete(r.id);
      } else {
        for (const r of pageRows) next.add(r.id);
      }
      return next;
    });
  }, [pageRows]);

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
      setBulk(bulkEmptyDraftLocal());
      setBulkConfirmOpen(false);
      await load();
    } finally {
      setBusy(null);
    }
  }

  async function doMerge() {
    if (!mergeSource || !mergeTargetId) return;
    setBusy("merge");
    try {
      const res = await fetch("/api/admin/ingredients/merge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sourceId: mergeSource.id, targetId: mergeTargetId }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        movedItems?: number;
        mergedItems?: number;
        skippedUnitConflicts?: number;
        error?: string;
      };
      if (res.ok) {
        toast({
          title: `Merged ${mergeSource.nameEn}`,
          description: `${data.movedItems ?? 0} moved · ${data.mergedItems ?? 0} summed · ${data.skippedUnitConflicts ?? 0} unit conflicts skipped`,
        });
        setMergeSource(null);
        setMergeTargetId("");
        setMergeQuery("");
        await load();
      } else {
        toast({
          title: "Merge failed",
          description: data.error ?? String(res.status),
          variant: "destructive",
        });
      }
    } finally {
      setBusy(null);
    }
  }

  const mergeCandidates = useMemo(() => {
    if (!mergeSource) return [];
    const q = normalizeIngredientSearch(mergeQuery);
    return rows
      .filter((r) => r.id !== mergeSource.id && (!q || (searchHaystackById.get(r.id) ?? "").includes(q)))
      .slice(0, 30);
  }, [mergeSource, mergeQuery, rows, searchHaystackById]);

  return (
    <div className="space-y-4" dir={dir} data-number-locale={isFa ? undefined : "latin"}>
      <AdminPageHeader
        title={text("مواد اولیه", "Ingredients")}
        subtitle={text(
          `${num(tab === "queue" ? sandboxRows.length : visibleRows.length)} نمایش‌داده‌شده · ${num(rows.length)} ثبت‌شده در سیستم`,
          `${String(tab === "queue" ? sandboxRows.length : visibleRows.length).padStart(2, "0")} shown · ${String(rows.length).padStart(2, "0")} in registry · is_flour ≡ type=flour · is_water ≡ type=water`,
        )}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Tabs value={tab} onValueChange={(v) => setTab(v as "registry" | "queue")}>
              <TabsList>
                <TabsTrigger value="registry" className="font-body text-xs font-bold">
                  {text("فهرست کل", "Registry")}
                </TabsTrigger>
                <TabsTrigger value="queue" className="gap-1.5 font-body text-xs font-bold">
                  {text("صف ارتقا", "Promotion queue")}
                  {sandboxRows.length > 0 && (
                    <Badge variant="default" size="xs" className="font-mono">
                      {num(sandboxRows.length)}
                    </Badge>
                  )}
                </TabsTrigger>
              </TabsList>
            </Tabs>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                exportToCsv(
                  `ingredients-${new Date().toISOString().slice(0, 10)}`,
                  [...INGREDIENT_CSV_HEADERS],
                  ingredientCsvRows(visibleRows),
                )
              }
              disabled={visibleRows.length === 0}
              className="gap-1.5 font-body text-xs font-bold"
            >
              <Download className="h-4 w-4" aria-hidden /> CSV
            </Button>
            <Button size="sm" onClick={() => setCreateOpen(true)} className="gap-1.5 font-body text-xs font-bold">
              <Plus className="h-4 w-4" aria-hidden /> {text("ماده جدید", "New ingredient")}
            </Button>
          </div>
        }
      />

      <Surface variant="flat" className="bg-surface-dim p-2.5 font-body text-xs text-ink-soft">
        {text(
          "ضریب آب خمیر فقط زمانی که گروه ماده «مایعات» باشد در فرمول نانوایی/شیرینی اعمال می‌شود و روی کالری تأثیری ندارد.",
          "Dough-water factors only affect bakery or pastry formulas when the ingredient's group is LIQUIDS. They approximate water content; they do not change calories or other recipe calculations.",
        )}
      </Surface>

      {loadError && <AdminErrorCard message={loadError} onRetry={retryLoad} />}

      {tab === "registry" && (
      <>
      {/* R2a — shareable vertical + facet filters (URL-backed) */}
      <AdminFilterBar className="flex-col items-stretch space-y-2.5">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={text("فیلتر دنیا", "Filter ingredients by vertical")}>
          <span className="font-body text-xs font-bold text-ink-soft">{text("دنیا:", "world:")}</span>
          {([
            { key: "all", label: text("همه", "ALL") },
            ...verticals.map((v) => ({ key: v.id, label: isFa ? v.nameFa : v.nameEn })),
            { key: "shared", label: text("مشترک", "shared") },
          ] as const).map(({ key, label }) => (
            <Button
              key={key}
              type="button"
              size="xs"
              variant={vertical === key ? "ink" : "outline"}
              aria-pressed={vertical === key}
              onClick={() => setFilter("vertical", key)}
              className="font-body text-xs font-bold"
            >
              {label}
            </Button>
          ))}
        </div>
        <div className="grid gap-2 sm:grid-cols-[minmax(14rem,1fr)_minmax(10rem,14rem)_auto] sm:items-center">
          <label className="sr-only" htmlFor="ingredient-search">{text("جستجوی ماده اولیه", "Search ingredients by Persian name, English name, or ID")}</label>
          <Input
            id="ingredient-search"
            type="search"
            value={query}
            onChange={(e) => setFilter("q", e.target.value)}
            placeholder={text("جستجوی نام یا شناسه ماده…", "Search name or ID…")}
            className="h-9 min-w-0 font-body text-xs"
          />
          <label className="sr-only" htmlFor="ingredient-type-filter">{text("فیلتر دسته‌بندی", "Filter ingredients by category")}</label>
          <Select value={typeFilter} onValueChange={(v) => setFilter("type", v)}>
            <SelectTrigger id="ingredient-type-filter" aria-label={text("فیلتر دسته‌بندی", "Filter ingredients by category")} className="h-9 min-w-0 font-body text-xs font-bold">
              <SelectValue placeholder={text("همه دسته‌ها", "All categories")} />
            </SelectTrigger>
            <SelectContent className="font-body text-xs">
              <SelectItem value="all">{text("همه دسته‌ها", "All categories")}</SelectItem>
              {typeOptions.map((type) => <SelectItem key={type} value={type}>{type}</SelectItem>)}
            </SelectContent>
          </Select>
          <label className="flex min-h-9 cursor-pointer items-center gap-2 rounded-base border-2 border-border bg-surface px-2.5 font-body text-xs font-bold text-ink shadow-hard-sm">
            <Checkbox
              checked={missingUnitOnly}
              onCheckedChange={(checked) => setFilter("unit", checked === true ? "missing" : "")}
            />
            {text("بدون واحد", "Missing unit")} · {num(missingUnitCount)}
          </label>
        </div>
        {tagChips.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter ingredients by facet tag">
            <span className="font-mono text-[9px] font-bold uppercase tracking-widest text-ink-soft">tags:</span>
            {tagChips.map(({ group, tags }) => (
              <span key={group} className="flex flex-wrap items-center gap-1">
                <span className="font-mono text-[9px] uppercase tracking-widest text-ink-soft/70">{group}:</span>
                {tags.map((t) => (
                  <Button
                    key={t.slug}
                    type="button"
                    size="xs"
                    variant={tagFilter === t.slug ? "default" : "outline"}
                    aria-pressed={tagFilter === t.slug}
                    onClick={() => setFilter("tag", tagFilter === t.slug ? "" : t.slug)}
                    title={`${t.nameEn} — ${t.nameFa}`}
                    className="font-mono text-[9px] uppercase tracking-wider"
                  >
                    {t.slug} · <span dir="rtl">{t.nameFa}</span>
                  </Button>
                ))}
              </span>
            ))}
          </div>
        )}
      </AdminFilterBar>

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
            setBulk(bulkEmptyDraftLocal());
          }}
        />
      )}

      <AdminListPagination page={safePage} pageSize={pageSize} total={visibleRows.length} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} />

      <IngredientTable
        visibleRows={pageRows}
        totalRows={rows.length}
        loading={loading}
        selected={selected}
        vertical={vertical}
        allVisibleSelected={allVisibleSelected}
        onToggleAllVisible={toggleAllVisible}
        onToggleSelected={toggleSelected}
        onEdit={(g) => { setPromoting(false); setEditing(toDraft(g, dietarySlugs)); }}
        onDelete={(g) => setPendingDelete(g)}
        onMerge={(g) => { setMergeSource(g); setMergeTargetId(""); setMergeQuery(""); }}
        onClearFilters={clearFilters}
      />
      <AdminListPagination page={safePage} pageSize={pageSize} total={visibleRows.length} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} />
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
        <AlertDialogContent className="max-w-md surface-raised" dir="ltr">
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
            <AlertDialogCancel className="border-2 border-border bg-surface font-mono text-xs font-bold uppercase tracking-wider">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void applyBulk();
              }}
              disabled={busy === "bulk"}
              className="border-2 border-border bg-brand font-mono text-xs font-bold uppercase tracking-wider text-surface hover:bg-brand-deep"
            >
              {busy === "bulk" ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : "Apply"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <IngredientEditDialog
        editing={editing}
        promoting={promoting}
        busy={busy}
        verticals={verticals}
        allergenTags={allergenTags}
        dietaryTags={dietaryTags}
        usageItems={usage.items}
        usageLoading={usage.loading}
        onEditingChange={setEditing}
        onSave={() => void saveEdit()}
        onClose={() => setEditing(null)}
      />

      <IngredientCreateDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        busy={busy}
        draft={newIng}
        onDraftChange={setNewIng}
        onSubmit={(e) => void create(e)}
      />

      {/* delete confirm — UI2: an unused sandbox row deletes cleanly; a used
          row is blocked server-side (the button still explains why) */}
      <AlertDialog open={!!pendingDelete} onOpenChange={(o) => !o && setPendingDelete(null)}>
        <AlertDialogContent className="max-w-sm surface-raised" dir="ltr">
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
                  {pendingDelete.nameEn} ({pendingDelete.type}) — used in{" "}
                  <strong className="text-ink">{pendingDelete.usageCount} formula rows</strong>. Deletion is blocked while in use.
                  {/* Rail E7 — show WHICH recipes, not just how many */}
                  <UsagePreview items={usage.items} loading={usage.loading} />
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="surface-raised-sm font-mono text-xs uppercase">Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); void doDelete(); }} disabled={busy === "delete"} className="border-2 border-border bg-brand font-mono text-xs uppercase text-surface">Delete · <span dir="rtl">حذف</span></AlertDialogAction>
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
                  <UsagePreview items={usage.items} loading={usage.loading} />
                </span>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="surface-raised-sm font-mono text-xs uppercase">Cancel · <span dir="rtl">لغو</span></AlertDialogCancel>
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

      <AlertDialog open={!!mergeSource} onOpenChange={(o) => { if (!o) { setMergeSource(null); setMergeTargetId(""); setMergeQuery(""); } }}>
        <AlertDialogContent className="max-w-md surface-raised" dir="ltr">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-mono text-sm font-bold uppercase tracking-widest">
              Merge duplicate ingredient
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3 font-mono text-xs text-ink-soft">
                {mergeSource && (
                  <p>
                    Move all formula rows from{" "}
                    <strong className="text-ink">{mergeSource.nameEn}</strong> ({mergeSource.id}) into canonical target and delete source:
                  </p>
                )}
                <Input
                  value={mergeQuery}
                  onChange={(e) => setMergeQuery(e.target.value)}
                  placeholder="Search target ingredient (FA / EN / id)..."
                  aria-label="Search target ingredient"
                  className="bg-cream text-xs"
                />
                <div className="max-h-48 overflow-y-auto border-2 border-line bg-cream">
                  {mergeCandidates.length === 0 ? (
                    <p className="p-3 text-center text-[11px] text-ink-soft">No matching target ingredients</p>
                  ) : (
                    mergeCandidates.map((cand) => (
                      <button
                        key={cand.id}
                        type="button"
                        onClick={() => setMergeTargetId(cand.id)}
                        className={`flex w-full items-center justify-between gap-2 border-b border-line px-3 py-2 text-left text-xs last:border-b-0 ${
                          mergeTargetId === cand.id ? "bg-mustard/30 font-bold text-ink" : "hover:bg-surface-dim"
                        }`}
                      >
                        <span className="min-w-0 truncate">
                          {cand.nameEn} · <span dir="rtl">{cand.nameFa}</span>
                        </span>
                        <span className="shrink-0 text-[10px] text-ink-soft">{cand.id}</span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="surface-raised-sm font-mono text-xs uppercase">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => { e.preventDefault(); void doMerge(); }}
              disabled={!mergeTargetId || busy === "merge"}
              className="border-2 border-border bg-brand font-mono text-xs uppercase text-surface disabled:opacity-50"
            >
              {busy === "merge" ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : "Merge & Delete Source"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

