"use client";
import { effectiveServings } from "@/lib/recipe-portions";

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Eye,
  EyeOff,
  Globe,
  LoaderCircle,
  Save,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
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
import { defaultMeasureMode } from "@/lib/units";
import { CALCULATORS } from "@/lib/tools/calculator-registry";
import { PickMediaButton } from "@/components/admin/media-picker";
import { SlugChip, CharMeter, RequiredMark } from "@/components/admin/field-affordances";
import dynamic from "next/dynamic";
import { toNumber } from "@/lib/bread-math";
import { startAutosaveTicker } from "@/lib/editor/autosave-ticker";
import {
  blockerLabels,
  calculatePublishBlockers,
  type PublishBlocker,
} from "@/lib/editor/publish-blockers";
import {
  UndoStack,
  UNDO_STACK_MAX,
  type UndoBridge,
} from "@/lib/editor/undo-stack";
import {
  INITIAL_SAVE_STATE,
  canStartSave,
  saveReducer,
  type SaveState,
} from "@/lib/editor/save-state";
import { isSaveShortcut } from "@/lib/editor/save-shortcut";
import { modeSwitchApply, syncMeasureModes } from "@/lib/editor/measure-mode-sync";
import { tabAfterKey } from "@/lib/editor/tablist-keys";
import type { AdminRecipeFull } from "@/lib/repositories/recipes";
import { BreadBuilder } from "./bread-builder";
import type { RegistryBundle } from "./bread-builder-shared";
import { builderSurfaceForVertical } from "@/lib/admin/builder-formula";
import { StepsWizard } from "./steps-wizard";
import { useRegistryWriteAccess } from "./registry-write-access";

/* Rail F3 — the six dedicated builders are CODE-SPLIT: only one surface
   ever renders per vertical, so the other ~5× component code must not be
   parsed on the edit route. BreadBuilder stays static (the permanent
   fallback + the extraction host). Tests import the builder modules
   DIRECTLY — their contracts are unaffected by this dispatch-only change. */
const BakeryBuilder = dynamic(() => import("./bakery-builder").then((m) => m.BakeryBuilder), { ssr: false });
const PastryBuilder = dynamic(() => import("./pastry-builder").then((m) => m.PastryBuilder), { ssr: false });
const CookingBuilder = dynamic(() => import("./cooking-builder").then((m) => m.CookingBuilder), { ssr: false });
const HealthBuilder = dynamic(() => import("./health-builder").then((m) => m.HealthBuilder), { ssr: false });
const CoffeeBuilder = dynamic(() => import("./coffee-builder").then((m) => m.CoffeeBuilder), { ssr: false });
const DrinksBuilder = dynamic(() => import("./drinks-builder").then((m) => m.DrinksBuilder), { ssr: false });

/**
 * RecipeEditor (R4b-1) — 4 tabs: BASE · BREAD BUILDER · STEPS · SEO.
 *
 * Persistence contract:
 *  - AUTOSAVE every 15s → PATCH { base, seo, variations: meta+steps }
 *    (formula ROWS are NEVER autosaved — explicit SAVE FORMULA per variation,
 *    mid-typing math must not hit the DB)
 *  - explicit SAVE button = same payload, with toast
 *  - publish states change ONLY via the publish endpoint (top bar)
 *  - unsaved-changes warning (beforeunload) while anything is dirty
 */

const TABS = ["BASE", "BUILDER", "STEPS", "SEO"] as const;
type Tab = (typeof TABS)[number];

export function RecipeEditor({
  initialRecipe,
  embedded = false,
  forcedTab,
  onDirtyChange,
  initialRegistries = null,
  onPublishGate,
  onHistoryBridge,
  onHistoryChange,
  onSaveStatusChange,
  onSaveRetryReady,
}: {
  initialRecipe: AdminRecipeFull;
  /** U — embedded in the shared EditorShell: no own header/tab-bar/publish */
  embedded?: boolean;
  /** U — shell-driven active tab (BASE | BUILDER | STEPS | SEO) */
  forcedTab?: Tab;
  /** U — dirty report for the shell save-status badge */
  onDirtyChange?: (dirty: boolean) => void;
  /** Rail E1 — live publish-blockers report; the shell defers its publish
   *  row to this (fail-closed: unknown = blocked until reported). */
  onPublishGate?: (blockers: PublishBlocker[]) => void;
  /** Rail E4 — register the undo/redo bridge with the shell (null on unmount). */
  onHistoryBridge?: (bridge: UndoBridge | null) => void;
  /** Rail E4 — fired after every history change so the shell re-reads state. */
  onHistoryChange?: () => void;
  /** Rail E6 — the save-lifecycle state report for the shell indicator. */
  onSaveStatusChange?: (state: SaveState) => void;
  /** Rail E6 — registers the retry verb (error state → re-save). */
  onSaveRetryReady?: (retry: (() => void) | null) => void;
  /** Rail F3 — the server page already loaded getRegistries(): it rides IN
   * as the initial state so the island's own duplicate bundle fetch is gone
   * (tag creation still appends into local state). */
  initialRegistries?: RegistryBundle | null;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const canManageRegistries = useRegistryWriteAccess();

  /* ── slices ─────────────────────────────────────────────── */
  const [base, setBase] = useState({
    titleFa: initialRecipe.titleFa,
    titleEn: initialRecipe.titleEn,
    slug: initialRecipe.slug,
    descriptionFa: initialRecipe.descriptionFa,
    descriptionEn: initialRecipe.descriptionEn,
    storyFaText: initialRecipe.storyFa.join("\n"),
    storyEnText: initialRecipe.storyEn.join("\n"),
    image: initialRecipe.image,
    verticalId: initialRecipe.verticalId,
    category: initialRecipe.category ?? "",
    difficulty: initialRecipe.difficulty,
    prepMin: String(initialRecipe.prepMin),
    cookMin: String(initialRecipe.cookMin),
    featured: initialRecipe.featured,
    isPro: initialRecipe.isPro,
    accessLevel: initialRecipe.accessLevel ?? (initialRecipe.isPro ? "club" : "public"),
    tagSlugs: initialRecipe.tagSlugs,
    relatedRecipeIds: initialRecipe.relatedRecipeIds,
    relatedArticleIds: initialRecipe.relatedArticleIds,
    relatedProductIds: initialRecipe.relatedProductIds,
    relatedToolIds: initialRecipe.relatedToolIds,
  });
  const [seo, setSeo] = useState({
    metaTitleFa: initialRecipe.metaTitleFa ?? "",
    metaTitleEn: initialRecipe.metaTitleEn ?? "",
    metaDescriptionFa: initialRecipe.metaDescriptionFa ?? "",
    metaDescriptionEn: initialRecipe.metaDescriptionEn ?? "",
  });
  const [variations, setVariations] = useState<
    (AdminRecipeFull["variations"][number] & { _formulaDirty?: boolean })[]
  >(initialRecipe.variations);
  const [pub, setPub] = useState({
    published: initialRecipe.published,
    statusFa: initialRecipe.statusFa,
    statusEn: initialRecipe.statusEn,
  });

  const [stateTab, setStateTab] = useState<Tab>("BASE");
  /* U — embedded mode: the shell's ?tab= drives the visible island */
  const tab: Tab = embedded && forcedTab ? forcedTab : stateTab;
  const [selectedVariationId, setSelectedVariationId] = useState<string>(
    initialRecipe.variations[0]?.id ?? "",
  );
  const [registries, setRegistries] = useState<RegistryBundle | null>(initialRegistries);
  const [autosaveDirty, setAutosaveDirty] = useState(false);
  /* Rail E6 — the save-lifecycle machine (idle/dirty/saving/saved/error).
     `saving` is derived so the ticker guard + button spinners stay unchanged. */
  const [saveState, dispatchSave] = useReducer(saveReducer, INITIAL_SAVE_STATE);
  const saving = saveState.status === "saving";
  const saveStateRef = useRef(saveState);
  useEffect(() => {
    saveStateRef.current = saveState;
  }, [saveState]);
  const [publishing, setPublishing] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [tagInput, setTagInput] = useState("");
  const [relationSearch, setRelationSearch] = useState<Record<string, string>>({});

  /* ── UNIFIED QUANTITY MODEL — vertical switch → mode sync ──
     Changing the world (BASE tab) re-applies each variation's default
     measure mode: empty formulas follow silently; formulas WITH rows
     only switch after a CONFIRM via the AlertDialog below (Rail F2 —
     the raw window.confirm in an effect is gone; rows are always
     preserved — the mode is interpretation, never destruction). The
     decision itself is pure (measure-mode-sync.ts, pinned by tests). */
  const [pendingModeSync, setPendingModeSync] = useState<{
    def: string;
    filled: number;
  } | null>(null);
  function changeVertical(verticalId: string) {
    if (verticalId === base.verticalId) return;
    const def = defaultMeasureMode(verticalId);
    const decision = syncMeasureModes(variations, def);
    setBase((current) => ({ ...current, verticalId }));
    if (decision.kind === "confirm") {
      setPendingModeSync({ def: decision.def, filled: decision.filled });
      return;
    }
    // silent path: variations WITHOUT rows re-apply the world default
    setVariations(
      (prev) =>
        prev
          .map((v) =>
            v.measureMode === def
              ? v
              : ({ ...v, measureMode: def, _formulaDirty: true } as typeof v),
          ),
    );
  }

  function applyPendingModeSwitch() {
    if (!pendingModeSync) return;
    const def = pendingModeSync.def;
    setVariations((prev) =>
      prev.map((v) =>
        modeSwitchApply(v, def)
          ? ({ ...v, measureMode: def, _formulaDirty: true } as typeof v)
          : v,
      ),
    );
    setPendingModeSync(null);
  }

  /* ── dirty tracking (skeleton-diff on JSON) ─────────────── */
  const snapshot = useMemo(
    () => JSON.stringify({ base, seo, variations }),
    [base, seo, variations],
  );
  const cleanRef = useRef(snapshot);
  useEffect(() => {
    const dirty = snapshot !== cleanRef.current;
    setAutosaveDirty(dirty);
    /* Rail E6 — mirror every transition into the save machine: an edit → dirty;
       a snapshot back to the committed baseline (undo) → CLEAN → idle. */
    dispatchSave({ type: dirty ? "EDIT" : "CLEAN" });
  }, [snapshot]);

  /* ── Rail E4 — UNDO/REDO safety net ─────────────────────────
     A checkpoint of the last COMMITTED state (cleanRef) is pushed BEFORE
     each save commits, so the 15s autosave can always be walked back. The
     stack is in-memory + snapshot-level (scoped out: server versioning,
     cross-refresh persistence, per-field granularity). All island state
     (base / seo / variations incl. steps + formula) rides the snapshot, so
     the step wizard and every builder are covered by construction — no
     per-widget push calls (documented deviation from the sketch). */
  const undoStackRef = useRef(new UndoStack(UNDO_STACK_MAX));
  const redoCacheRef = useRef<string[]>([]);
  const snapshotRef = useRef(snapshot);
  const historyCbRef = useRef(onHistoryChange);
  useEffect(() => {
    snapshotRef.current = snapshot;
    historyCbRef.current = onHistoryChange;
  }, [snapshot, onHistoryChange]);

  function restoreFromSnapshot(json: string) {
    try {
      const parsed = JSON.parse(json) as {
        base: typeof base;
        seo: typeof seo;
        variations: typeof variations;
      };
      setBase(parsed.base);
      setSeo(parsed.seo);
      setVariations(parsed.variations);
      setPendingModeSync(null);
    } catch {
      /* malformed snapshot — leave state untouched */
    }
  }

  /** coarse, honest label from WHICH slice moved (no per-field diffing) */
  function checkpointLabel(prev: string, next: string): string {
    try {
      const a = JSON.parse(prev) as { base: unknown; seo: unknown; variations: unknown };
      const b = JSON.parse(next) as { base: unknown; seo: unknown; variations: unknown };
      const changed: string[] = [];
      if (JSON.stringify(a.base) !== JSON.stringify(b.base)) changed.push("Base fields");
      if (JSON.stringify(a.variations) !== JSON.stringify(b.variations)) changed.push("Formula / variations");
      if (JSON.stringify(a.seo) !== JSON.stringify(b.seo)) changed.push("SEO");
      return changed.length ? `${changed.join(" + ")} edit` : "Edit";
    } catch {
      return "Edit";
    }
  }

  function historyUndo() {
    const entry = undoStackRef.current.undo();
    if (!entry) return;
    redoCacheRef.current.push(snapshotRef.current); // retain every forward step
    restoreFromSnapshot(entry.snapshot);
    historyCbRef.current?.();
  }

  function historyRedo() {
    const forward = redoCacheRef.current.pop();
    if (!forward) return;
    undoStackRef.current.redo();
    restoreFromSnapshot(forward);
    historyCbRef.current?.();
  }

  const bridgeCbRef = useRef(onHistoryBridge);
  useEffect(() => {
    bridgeCbRef.current = onHistoryBridge;
  }, [onHistoryBridge]);
  useEffect(() => {
    bridgeCbRef.current?.({
      undo: historyUndo,
      redo: historyRedo,
      canUndo: () => undoStackRef.current.canUndo(),
      canRedo: () => redoCacheRef.current.length > 0,
      lastLabel: () => undoStackRef.current.lastLabel(),
    });
    return () => bridgeCbRef.current?.(null);
  }, []);

  /* U — report dirty state to the shared EditorShell save-status badge */
  const dirtyCbRef = useRef(onDirtyChange);
  useEffect(() => {
    dirtyCbRef.current = onDirtyChange;
  }, [onDirtyChange]);
  useEffect(() => {
    dirtyCbRef.current?.(autosaveDirty);
  }, [autosaveDirty]);

  /* ── payload builders ───────────────────────────────────── */
  const buildAutosavePayload = useCallback(
    () => ({
      // In the unified editor, Family owns shared recipe fields. The builder
      // writes only its independent slug/relationship fields plus variations,
      // so a stale hidden island can never overwrite Family's newer edits.
      base: embedded ? {
        slug: base.slug,
        relatedRecipeIds: base.relatedRecipeIds,
        relatedArticleIds: base.relatedArticleIds,
        relatedProductIds: base.relatedProductIds,
        relatedToolIds: base.relatedToolIds,
      } : {
        titleFa: base.titleFa.trim(),
        titleEn: base.titleEn.trim(),
        slug: base.slug,
        descriptionFa: base.descriptionFa,
        descriptionEn: base.descriptionEn,
        storyFa: base.storyFaText.split("\n").map((s) => s.trim()).filter(Boolean),
        storyEn: base.storyEnText.split("\n").map((s) => s.trim()).filter(Boolean),
        image: base.image,
        verticalId: base.verticalId,
        category: base.category || null,
        difficulty: base.difficulty,
        prepMin: toNumber(base.prepMin),
        cookMin: toNumber(base.cookMin),
        featured: base.featured,
        isPro: base.isPro,
        accessLevel: base.accessLevel,
        tagSlugs: base.tagSlugs,
        relatedRecipeIds: base.relatedRecipeIds,
        relatedArticleIds: base.relatedArticleIds,
        relatedProductIds: base.relatedProductIds,
        relatedToolIds: base.relatedToolIds,
      },
      ...(!embedded ? { seo: {
        metaTitleFa: seo.metaTitleFa || null,
        metaTitleEn: seo.metaTitleEn || null,
        metaDescriptionFa: seo.metaDescriptionFa || null,
        metaDescriptionEn: seo.metaDescriptionEn || null,
      } } : {}),
      variations: variations.map((v) => ({
        id: v.id,
        slug: v.slug,
        nameFa: v.nameFa,
        nameEn: v.nameEn,
        source: v.source,
        targetPieces: v.targetPieces,
        servings: v.servings,
        targetWeightPerPieceG: v.targetWeightPerPieceG,
        fermentType: v.fermentType,
        fermentHours: v.fermentHours,
        fermentTempC: v.fermentTempC,
        published: v.published,
        isPro: v.isPro,
        accessLevel: v.accessLevel ?? (v.isPro ? "club" : "public"),
        proNotesFa: v.proNotesFa,
        proNotesEn: v.proNotesEn,
        prefermentType: v.prefermentType,
        prefermentFlourPct: v.prefermentFlourPct,
        prefermentHydrationPct: v.prefermentHydrationPct,
        prefermentYeastPct: v.prefermentYeastPct,
        starterHydrationPct: v.starterHydrationPct,
        topping: v.topping,
        bakingProfile: v.bakingProfile,
        steps: v.steps,
      })),
    }),
    [base, embedded, seo, variations],
  );

  const saveNow = useCallback(
    async (mode: "autosave" | "explicit") => {
      if (mode === "explicit" && base.slug.trim()) {
        const check = await fetch(
          `/api/admin/recipes/slug-check?slug=${encodeURIComponent(base.slug)}&excludeId=${initialRecipe.id}`,
        ).then((r) => (r.ok ? r.json() : null));
        if (check?.taken) {
          toast({
            title: "Slug taken",
            description: `Free suggestion: ${check.suggestion}`,
            variant: "destructive",
          });
          return;
        }
      }
      if (!canStartSave(saveStateRef.current)) return; // Rail E6 — never stack saves
      dispatchSave({ type: "SAVE_START" });
      try {
        /* Rail E4 — checkpoint the last COMMITTED state before this save
           commits (only when there is real dirt) so undo can walk back. */
        if (snapshotRef.current !== cleanRef.current) {
          undoStackRef.current.push(
            cleanRef.current,
            checkpointLabel(cleanRef.current, snapshotRef.current),
          );
          redoCacheRef.current = [];
          historyCbRef.current?.();
        }
        const res = await fetch(`/api/admin/recipes/${initialRecipe.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...buildAutosavePayload(),
            /* Rail F1 — the mid-typing draft save revalidates only this
               recipe's own pages; explicit saves still full-sweep. */
            ...(mode === "autosave" ? { scope: "autosave" } : {}),
          }),
        });
        if (res.status === 409) {
          dispatchSave({ type: "SAVE_FAIL", error: "slug_taken" });
          toast({ title: "Slug taken", variant: "destructive" });
          return;
        }
        if (!res.ok) throw new Error(String(res.status));
        cleanRef.current = snapshot;
        // A newer snapshot may have been edited while this request was in
        // flight. Only the captured snapshot is now clean.
        setAutosaveDirty(snapshotRef.current !== snapshot);
        dispatchSave({ type: "SAVE_OK", at: Date.now() });
        if (mode === "explicit") {
          toast({ title: "Saved", description: "Draft stored in PostgreSQL." });
        }
      } catch (err) {
        /* Rail E6 — capture the failure for the persistent error state */
        dispatchSave({ type: "SAVE_FAIL", error: err instanceof Error ? err.message : "unknown" });
        if (mode === "explicit") {
          toast({ title: "Save failed", variant: "destructive" });
        }
      }
    },
    [base.slug, buildAutosavePayload, initialRecipe.id, snapshot, toast],
  );

  /* 15s autosave — only while dirty, never mid-flight. The interval must NOT
     depend on saveNow (its payload builders rebind on every keystroke — a
     new interval identity each time would let continuous typing defer saves
     indefinitely), so the callback and the dirty/saving guards ride refs and
     the interval is stable for the component's lifetime (Rail F1). The
     cadence contract lives in the extracted, timer-tested helper. */
  const saveNowRef = useRef(saveNow);
  const autosaveGuardRef = useRef({ autosaveDirty, saving });
  useEffect(() => {
    saveNowRef.current = saveNow;
    autosaveGuardRef.current = { autosaveDirty, saving };
  }, [saveNow, autosaveDirty, saving]);
  useEffect(() => {
    return startAutosaveTicker({
      tick: () => void saveNowRef.current("autosave"),
      shouldRun: () => ({
        dirty: autosaveGuardRef.current.autosaveDirty,
        saving: autosaveGuardRef.current.saving,
      }),
      intervalMs: 15_000,
    });
  }, []);

  /* Rail E9 Win 5 — Ctrl/Cmd+S runs the EXPLICIT save (slug check + full
     sweep) and swallows the browser save dialog. saveNow already refuses to
     stack while a save is in flight (Rail E6), so a rapid double-press is a
     no-op; Ctrl+Z (Rail E4 undo) is a different key and unaffected. Bound
     once via the ref so continuous typing never re-binds the listener. */
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isSaveShortcut(event)) {
        event.preventDefault();
        void saveNowRef.current("explicit");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  /* Rail E6 — "Saved ✓" is transient: after 2s of no new edits → idle. A new
     EDIT during that window re-enters dirty and the timer is torn down. */
  useEffect(() => {
    if (saveState.status !== "saved") return;
    const t = window.setTimeout(() => dispatchSave({ type: "SAVED_EXPIRE" }), 2000);
    return () => window.clearTimeout(t);
  }, [saveState.status]);

  /* Rail E6 — report the save lifecycle to the shell's indicator. */
  const saveStatusCbRef = useRef(onSaveStatusChange);
  useEffect(() => {
    saveStatusCbRef.current = onSaveStatusChange;
  }, [onSaveStatusChange]);
  useEffect(() => {
    saveStatusCbRef.current?.(saveState);
  }, [saveState]);

  /* Rail E6 — hand the shell a retry verb for the error state (re-runs the
     explicit save, which re-checks the slug + full-sweeps). */
  const retryCbRef = useRef(onSaveRetryReady);
  useEffect(() => {
    retryCbRef.current = onSaveRetryReady;
  }, [onSaveRetryReady]);
  useEffect(() => {
    retryCbRef.current?.(() => void saveNowRef.current("explicit"));
    return () => retryCbRef.current?.(null);
  }, []);

  // unsaved-changes warning covers autosavable + formula dirt
  const anyDirty =
    autosaveDirty || variations.some((v) => v._formulaDirty);
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (anyDirty) e.preventDefault();
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [anyDirty]);

  /* ── registries: server-provided (Rail F3) — tag creation appends into
     local state; no separate client-side bundle fetch any more. ── */

  /* ── publish ────────────────────────────────────────────── */
  async function doPublish(locale: "fa" | "en" | "all", action: "publish" | "unpublish") {
    setPublishing(`${locale}:${action}`);
    try {
      const res = await fetch(`/api/admin/recipes/${initialRecipe.id}/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locale, action }),
      });
      const data = (await res.json()) as {
        published?: boolean;
        statusFa?: string;
        statusEn?: string;
        touched?: string[];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error ?? String(res.status));
      setPub({
        published: data.published ?? false,
        statusFa: data.statusFa ?? "draft",
        statusEn: data.statusEn ?? "draft",
      });
      if (action === "publish") {
        toast({ title: "منتشر شد — در دسترس عموم", description: `${data.touched?.length ?? 0} routes revalidated.` });
      } else {
        toast({ title: "Unpublished", description: "Hidden from the public site." });
      }
    } catch {
      toast({ title: "Publish failed", variant: "destructive" });
    } finally {
      setPublishing(null);
    }
  }

  /* ── delete recipe ──────────────────────────────────────── */
  async function doDelete() {
    const res = await fetch(`/api/admin/recipes/${initialRecipe.id}`, { method: "DELETE" });
    if (res.ok) {
      toast({ title: "Recipe deleted" });
      router.push("/admin/recipes");
    } else {
      toast({ title: "Delete failed", variant: "destructive" });
    }
  }

  /* ── tag create-on-type ─────────────────────────────────── */
  async function addTag(raw: string) {
    const name = raw.trim();
    if (!name) return;
    const existing = registries?.tags.find(
      (t) => t.nameFa === name || t.nameEn.toLowerCase() === name.toLowerCase() || t.slug === name,
    );
    if (existing) {
      if (!base.tagSlugs.includes(existing.slug)) {
        setBase((b) => ({ ...b, tagSlugs: [...b.tagSlugs, existing.slug] }));
      }
      setTagInput("");
      return;
    }
    if (!canManageRegistries) {
      toast({ title: "Choose an existing tag", description: "Ask an administrator to add a new shared tag.", variant: "destructive" });
      return;
    }
    const res = await fetch("/api/admin/tags", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nameFa: name, nameEn: name }),
    });
    if (res.status === 201) {
      const tag = (await res.json()) as RegistryBundle["tags"][number];
      setRegistries((r) => (r ? { ...r, tags: [...r.tags, tag] } : r));
      setBase((b) => ({ ...b, tagSlugs: [...b.tagSlugs, tag.slug] }));
      setTagInput("");
      toast({ title: `Tag created: ${tag.slug}` });
    }
  }

  /* ── publish gate ─────────────────────────────────────────
     Rail E1 — the rule is the EXTRACTED pure function (same oracle the
     unified shell header now defers to); the island keeps rendering its
     chip and additionally REPORTS the gate upward through
     onPublishGate so the shell's publish row is blocked in — fail-closed. */
  const selectedVariation = variations.find((v) => v.id === selectedVariationId) ?? variations[0];
  const selectedServings = effectiveServings(selectedVariation ?? {}, initialRecipe) ?? undefined;
  const gateBlockers = calculatePublishBlockers({
    titleFa: base.titleFa,
    titleEn: base.titleEn,
    servings: initialRecipe.servings,
    variation: selectedVariation ?? null,
  });
  const blockers = blockerLabels(gateBlockers);
  const onBlockersKey = blockers.join("|");
  useEffect(() => {
    onPublishGate?.(gateBlockers);
  }, [onBlockersKey]);

  const patchVariation = useCallback(
    (vid: string, patch: Partial<AdminRecipeFull["variations"][number]>) => {
      setVariations((prev) => prev.map((v) => (v.id === vid ? { ...v, ...patch } : v)));
    },
    [],
  );

  const inputCls = "h-10 border-2 border-ink bg-cream text-sm";
  const labelCls = "font-mono text-xs uppercase tracking-wider";

  return (
    <div className="kb-aware space-y-4" dir="ltr">
      {/* ── header ──────────────────────────────────────────────
          U — embedded mode renders only the island action bar
          (Save + status + blockers); titles, tabs and PUBLISH live
          in the shared EditorShell. */}
      {embedded ? (
        <div className="flex flex-wrap items-center gap-2 surface-raised p-3">
          <Button
            onClick={() => void saveNow("explicit")}
            disabled={saving}
            title="Save (Ctrl+S)"
            className="flex min-h-[36px] items-center gap-2 border-2 border-ink bg-ink font-mono text-[11px] font-bold uppercase tracking-wider text-cream shadow-hard-sm hover:bg-ink-soft"
          >
            {saving ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : <Save className="h-4 w-4" aria-hidden />}
            Save
          </Button>
          <span
            className={cn(
              "border-2 px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-widest",
              autosaveDirty ? "border-mustard bg-mustard/20 text-crust" : "border-leaf-deep bg-leaf/10 text-leaf-deep",
            )}
          >
            {autosaveDirty ? "unsaved · autosave 15s" : "all saved"}
          </span>
          {blockers.length > 0 && (
            <span className="flex items-center gap-1.5 border-2 border-mustard bg-mustard/10 px-2 py-1 font-mono text-[10px] text-crust">
              <TriangleAlert className="h-3.5 w-3.5 shrink-0" aria-hidden />
              publish blocked: {blockers.join(" · ")}
            </span>
          )}
          <span className="ml-auto font-mono text-[10px] uppercase tracking-wider text-ink-soft">
            publish via the shell header
          </span>
        </div>
      ) : (
      <div className="space-y-3 surface-raised p-4">
        <div className="flex flex-col gap-2 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-ink-soft">
              recipe editor · /recipes/{base.slug}
            </p>
            <h1 dir="rtl" className="truncate text-lg font-bold">{base.titleFa || "—"}</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              onClick={() => void saveNow("explicit")}
              disabled={saving}
              title="Save (Ctrl+S)"
              className="flex min-h-[40px] items-center gap-2 border-2 border-ink bg-ink font-mono text-[11px] font-bold uppercase tracking-wider text-cream shadow-hard-sm hover:bg-ink-soft"
            >
              {saving ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : <Save className="h-4 w-4" aria-hidden />}
              Save
            </Button>
            <span
              className={cn(
                "border-2 px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-widest",
                autosaveDirty ? "border-mustard bg-mustard/20 text-crust" : "border-leaf-deep bg-leaf/10 text-leaf-deep",
              )}
            >
              {autosaveDirty ? "unsaved · autosave 15s" : "all saved"}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t-2 border-line pt-3">
          <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">publish:</span>
          <Button
            onClick={() => void doPublish("fa", pub.statusFa === "published" ? "unpublish" : "publish")}
            disabled={!!publishing || (pub.statusFa !== "published" && blockers.length > 0)}
            className={cn(
              "min-h-[36px] border-2 border-ink px-3 font-mono text-[10px] font-bold uppercase tracking-widest shadow-hard-sm",
              pub.statusFa === "published" ? "bg-leaf-deep text-surface hover:bg-leaf-deep" : "bg-surface hover:bg-surface-dim",
            )}
          >
            {pub.statusFa === "published" ? <Eye className="mr-1 inline h-3.5 w-3.5" /> : <EyeOff className="mr-1 inline h-3.5 w-3.5" />}
            FA
          </Button>
          <Button
            onClick={() => void doPublish("en", pub.statusEn === "published" ? "unpublish" : "publish")}
            disabled={!!publishing || (pub.statusEn !== "published" && blockers.length > 0)}
            className={cn(
              "min-h-[36px] border-2 border-ink px-3 font-mono text-[10px] font-bold uppercase tracking-widest shadow-hard-sm",
              pub.statusEn === "published" ? "bg-leaf-deep text-surface hover:bg-leaf-deep" : "bg-surface hover:bg-surface-dim",
            )}
          >
            {pub.statusEn === "published" ? <Eye className="mr-1 inline h-3.5 w-3.5" /> : <EyeOff className="mr-1 inline h-3.5 w-3.5" />}
            EN
          </Button>
          <Button
            onClick={() => void doPublish("all", pub.published ? "unpublish" : "publish")}
            disabled={!!publishing || (!pub.published && blockers.length > 0)}
            className={cn(
              "min-h-[36px] border-2 border-ink px-3 font-mono text-[10px] font-bold uppercase tracking-widest shadow-hard-sm",
              pub.published ? "bg-brand-deep text-surface hover:bg-brand-deep" : "bg-surface hover:bg-surface-dim",
            )}
          >
            <Globe className="mr-1 inline h-3.5 w-3.5" />
            {pub.published ? "PUBLIC" : "HIDDEN"}
          </Button>
          {blockers.length > 0 && (
            <span className="flex items-center gap-1.5 border-2 border-mustard bg-mustard/10 px-2 py-1 font-mono text-[10px] text-crust">
              <TriangleAlert className="h-3.5 w-3.5 shrink-0" aria-hidden />
              publish blocked: {blockers.join(" · ")}
            </span>
          )}
        </div>
      </div>
      )}

      {/* ── tabs (hidden in embedded mode — the shell owns them) ── */}
      {!embedded && (
      <div
        className="flex flex-wrap gap-1 border-b-2 border-ink"
        role="tablist"
        aria-label="Editor sections"
        onKeyDown={(e) => {
          const next = tabAfterKey(TABS, tab, e.key);
          if (next !== null) {
            e.preventDefault();
            setStateTab(next as typeof tab);
          }
        }}
      >
        {TABS.map((t) => (
          <button
            key={t}
            id={`editor-tab-${t.toLowerCase()}`}
            role="tab"
            aria-selected={tab === t}
            aria-controls={`editor-panel-${t.toLowerCase()}`}
            tabIndex={tab === t ? 0 : -1}
            onClick={() => setStateTab(t)}
            onKeyDown={(e) => {
              const next = tabAfterKey(TABS, tab, e.key);
              if (next !== null) {
                e.preventDefault();
                setStateTab(next as typeof TABS[number]);
              }
            }}
            className={cn(
              "min-h-[40px] shrink-0 border-2 border-b-0 px-4 font-mono text-[11px] font-bold uppercase tracking-widest transition-colors",
              tab === t ? "border-ink bg-ink text-cream" : "border-transparent text-ink-soft hover:text-ink",
            )}
          >
            {t}
          </button>
        ))}
      </div>
      )}

      {/* Embedded shell exposes the builder-owned links separately, while
          shared family fields stay in the Family editor. */}
      {tab === "BASE" && embedded && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-3 surface-raised p-4">
            <h2 className="font-mono text-xs font-bold uppercase tracking-[0.2em]">Identity</h2>
            <div className="space-y-1.5">
              <Label className={labelCls} htmlFor="ed-slug">Slug</Label>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs text-ink-soft">/recipes/</span>
                <Input id="ed-slug" value={base.slug} onChange={(e) => setBase((b) => ({ ...b, slug: e.target.value }))} className={cn(inputCls, "flex-1 font-mono")} />
              </div>
              <SlugChip kind="recipes" slug={base.slug} excludeId={initialRecipe.id} />
            </div>
            <p className="text-xs leading-5 text-ink-soft">عنوان، شرح، دسته‌بندی و تصویر در برگهٔ FAMILY ویرایش می‌شوند.</p>
          </div>
          <div className="space-y-3 surface-raised p-4">
            <h2 className="font-mono text-xs font-bold uppercase tracking-[0.2em]">Related content</h2>
            {([
              ["recipes", "Related recipes", "recipesLight", "relatedRecipeIds", (x: { id: string; slug: string; titleFa: string }) => x.titleFa],
              ["articles", "Related articles", "articlesLight", "relatedArticleIds", (x: { id: string; slug: string; titleFa: string }) => x.titleFa],
              ["products", "Related products", "productsLight", "relatedProductIds", (x: { id: string; slug: string; nameFa: string }) => x.nameFa],
            ] as const).map(([key, label, lightKey, field, titleOf]) => {
              const selectedIds = base[field];
              const setSelected = (ids: string[]) => setBase((b) => ({ ...b, [field]: ids }));
              const query = relationSearch[key] ?? "";
              const available = (registries?.[lightKey] ?? []).filter((x) =>
                x.id !== initialRecipe.id && x.slug !== base.slug && !selectedIds.includes(x.slug) && !selectedIds.includes(x.id) &&
                `${titleOf(x as never)} ${x.slug}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()),
              );
              return (
                <div key={key} className="space-y-1.5">
                  <Label className={labelCls}>{label}</Label>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedIds.map((rid) => {
                      const item = (registries?.[lightKey] ?? []).find((x) => x.slug === rid || x.id === rid);
                      return (
                        <Badge key={rid} variant="neutral" size="sm" className="gap-1">
                          <span dir="rtl">{item ? titleOf(item as never) : rid}</span>
                          <button type="button" aria-label={`remove ${key} ${rid}`} onClick={() => setSelected(selectedIds.filter((x) => x !== rid))} className="ml-0.5 rounded-sm px-0.5 font-mono text-[10px] text-brand-deep hover:bg-brand/10">✕</button>
                        </Badge>
                      );
                    })}
                    {selectedIds.length === 0 && <span className="font-mono text-[10px] text-ink-soft">none</span>}
                  </div>
                  <Input
                    value={query}
                    onChange={(event) => setRelationSearch((current) => ({ ...current, [key]: event.target.value }))}
                    aria-label={`Search ${label}`}
                    placeholder="Search by name or slug…"
                    className="h-9 border-2 border-ink bg-cream font-mono text-xs"
                  />
                  <Select
                    onValueChange={(rid) => {
                      if (rid && !selectedIds.includes(rid)) setSelected([...selectedIds, rid]);
                      setRelationSearch((current) => ({ ...current, [key]: "" }));
                    }}
                    value=""
                  >
                    <SelectTrigger className="h-9 w-full border-2 border-ink bg-cream font-mono text-xs"><SelectValue placeholder="+ add…" /></SelectTrigger>
                    <SelectContent className="max-h-60 border-2 border-ink font-mono text-xs">
                      {available.map((x) => (
                        <SelectItem key={x.id} value={x.slug}>{titleOf(x as never)}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {query.trim() && available.length === 0 && <p className="font-mono text-[10px] text-ink-soft">No matches.</p>}
                </div>
              );
            })}
            <RelatedToolsPicker
              selected={base.relatedToolIds}
              onChange={(relatedToolIds) => setBase((b) => ({ ...b, relatedToolIds }))}
            />
          </div>
        </div>
      )}

      {/* ── BASE ──────────────────────────────────────────────── */}
      {tab === "BASE" && !embedded && (
        <div role="tabpanel" id="editor-panel-base" aria-labelledby="editor-tab-base" className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-3 surface-raised p-4">
            <h2 className="font-mono text-xs font-bold uppercase tracking-[0.2em]">Identity</h2>
            <div className="space-y-1.5">
              <Label className={labelCls} htmlFor="ed-fa">عنوان فارسی <RequiredMark /></Label>
              <Input id="ed-fa" dir="rtl" value={base.titleFa} onChange={(e) => setBase((b) => ({ ...b, titleFa: e.target.value }))} className={cn(inputCls, "text-right")} />
              <CharMeter value={base.titleFa} max={120} />
            </div>
            <div className="space-y-1.5">
              <Label className={labelCls} htmlFor="ed-en">English title <RequiredMark /></Label>
              <Input id="ed-en" value={base.titleEn} onChange={(e) => setBase((b) => ({ ...b, titleEn: e.target.value }))} className={cn(inputCls, "font-mono")} />
              <CharMeter value={base.titleEn} max={120} />
            </div>
            <div className="space-y-1.5">
              <Label className={labelCls} htmlFor="ed-slug">Slug</Label>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs text-ink-soft">/recipes/</span>
                <Input id="ed-slug" value={base.slug} onChange={(e) => setBase((b) => ({ ...b, slug: e.target.value }))} className={cn(inputCls, "flex-1 font-mono")} />
              </div>
              {/* D2 — live availability chip (debounced, excludes self) */}
              <SlugChip kind="recipes" slug={base.slug} excludeId={initialRecipe.id} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className={labelCls} htmlFor="ed-diff">Difficulty</Label>
                <Select value={base.difficulty} onValueChange={(v) => setBase((b) => ({ ...b, difficulty: v }))}>
                  <SelectTrigger id="ed-diff" className={cn(inputCls, "w-full font-mono text-xs uppercase")}><SelectValue /></SelectTrigger>
                  <SelectContent className="border-2 border-ink font-mono text-xs">
                    <SelectItem value="easy">EASY</SelectItem>
                    <SelectItem value="medium">MEDIUM</SelectItem>
                    <SelectItem value="advanced">ADVANCED</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className={labelCls} htmlFor="ed-vert">World</Label>
                <Select value={base.verticalId} onValueChange={changeVertical}>
                  <SelectTrigger id="ed-vert" className={cn(inputCls, "w-full font-mono text-xs uppercase")}><SelectValue /></SelectTrigger>
                  <SelectContent className="border-2 border-ink font-mono text-xs">
                    {(registries?.verticals ?? []).map((v) => (
                      <SelectItem key={v.id} value={v.id}>{v.nameEn.toUpperCase()}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label className={labelCls} htmlFor="ed-prep">Prep min</Label>
                <Input id="ed-prep" inputMode="numeric" value={base.prepMin} onChange={(e) => setBase((b) => ({ ...b, prepMin: e.target.value }))} className={cn(inputCls, "font-mono")} />
              </div>
              <div className="space-y-1.5">
                <Label className={labelCls} htmlFor="ed-cook">Cook min</Label>
                <Input id="ed-cook" inputMode="numeric" value={base.cookMin} onChange={(e) => setBase((b) => ({ ...b, cookMin: e.target.value }))} className={cn(inputCls, "font-mono")} />
              </div>
              <div className="space-y-1.5">
                <Label className={labelCls} htmlFor="ed-cat">Category</Label>
                <Input id="ed-cat" value={base.category} onChange={(e) => setBase((b) => ({ ...b, category: e.target.value }))} className={cn(inputCls, "font-mono text-xs")} />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-6 pt-1">
              <label className="flex cursor-pointer items-center gap-2.5 font-mono text-[11px] uppercase tracking-wider">
                <Switch checked={base.featured} onCheckedChange={(c) => setBase((b) => ({ ...b, featured: c }))} />
                <span>featured</span>
              </label>
              <label className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider">
                <span className="text-sm font-semibold">سطح دسترسی محتوا</span>
                <Select value={base.accessLevel} onValueChange={(value: "public" | "club" | "pro") => setBase((b) => ({ ...b, accessLevel: value, isPro: value !== "public" }))}>
                  <SelectTrigger className="w-52" dir="rtl"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="public">عمومی</SelectItem>
                    <SelectItem value="club">بایت‌کلاب</SelectItem>
                    <SelectItem value="pro">بایت حرفه‌ای</SelectItem>
                  </SelectContent>
                </Select>
              </label>
            </div>
          </div>

          <div className="space-y-3 surface-raised p-4">
            <h2 className="font-mono text-xs font-bold uppercase tracking-[0.2em]">Description + story</h2>
            <div className="space-y-1.5">
              <Label className={labelCls} htmlFor="ed-desc-fa">توضیح کوتاه (FA)</Label>
              <Textarea id="ed-desc-fa" dir="rtl" value={base.descriptionFa} onChange={(e) => setBase((b) => ({ ...b, descriptionFa: e.target.value }))} className="min-h-[70px] border-2 border-ink bg-cream text-right text-sm" />
              <CharMeter value={base.descriptionFa} max={2000} />
            </div>
            <div className="space-y-1.5">
              <Label className={labelCls} htmlFor="ed-desc-en">Short description (EN)</Label>
              <Textarea id="ed-desc-en" value={base.descriptionEn} onChange={(e) => setBase((b) => ({ ...b, descriptionEn: e.target.value }))} className="min-h-[70px] border-2 border-ink bg-cream text-sm" />
              <CharMeter value={base.descriptionEn} max={2000} />
            </div>
            <div className="space-y-1.5">
              <Label className={labelCls} htmlFor="ed-story-fa">داستان (FA) — هر پاراگراف در یک خط</Label>
              <Textarea id="ed-story-fa" dir="rtl" value={base.storyFaText} onChange={(e) => setBase((b) => ({ ...b, storyFaText: e.target.value }))} className="min-h-[100px] border-2 border-ink bg-cream text-right text-sm" />
            </div>
            <div className="space-y-1.5">
              <Label className={labelCls} htmlFor="ed-story-en">Story (EN) — one paragraph per line</Label>
              <Textarea id="ed-story-en" value={base.storyEnText} onChange={(e) => setBase((b) => ({ ...b, storyEnText: e.target.value }))} className="min-h-[100px] border-2 border-ink bg-cream text-sm" />
            </div>
            <div className="space-y-1.5">
              <Label className={labelCls} htmlFor="ed-img">Hero image URL</Label>
              <Input id="ed-img" value={base.image} onChange={(e) => setBase((b) => ({ ...b, image: e.target.value }))} placeholder="/uploads/… or /img/…" className={cn(inputCls, "font-mono text-xs")} />
              <PickMediaButton onPick={(url) => setBase((b) => ({ ...b, image: url }))} />
            </div>
          </div>

          <div className="space-y-3 surface-raised p-4">
            <h2 className="font-mono text-xs font-bold uppercase tracking-[0.2em]">Tags</h2>
            <div className="flex flex-wrap gap-1.5">
              {base.tagSlugs.map((slug) => {
                const t = registries?.tags.find((x) => x.slug === slug);
                return (
                  <Badge key={slug} variant="neutral" size="sm" dir="rtl" className="gap-1">
                    {t?.nameFa ?? slug}
                    <button
                      type="button"
                      aria-label={`remove tag ${slug}`}
                      onClick={() => setBase((b) => ({ ...b, tagSlugs: b.tagSlugs.filter((s) => s !== slug) }))}
                      className="ml-0.5 rounded-sm px-0.5 font-mono text-[10px] text-brand-deep hover:bg-brand/10"
                    >
                      ✕
                    </button>
                  </Badge>
                );
              })}
              {base.tagSlugs.length === 0 && <span className="font-mono text-[10px] text-ink-soft">no tags yet</span>}
            </div>
            <div className="space-y-1.5">
              <Label className={labelCls} htmlFor="ed-tag">{canManageRegistries ? "Add tag (type + Enter — creates on the fly)" : "Choose an existing tag"}</Label>
              <Input
                id="ed-tag"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void addTag(tagInput);
                  }
                }}
                list="tag-suggestions"
                className={cn(inputCls, "text-sm")}
              />
              <datalist id="tag-suggestions">
                {(registries?.tags ?? []).map((t) => (
                  <option key={t.id} value={t.nameFa}>{t.nameEn}</option>
                ))}
              </datalist>
            </div>
          </div>

          <div className="space-y-3 surface-raised p-4">
            <h2 className="font-mono text-xs font-bold uppercase tracking-[0.2em]">Related content</h2>
            {([
              ["recipes", "Related recipes", "recipesLight", base.relatedRecipeIds, (x: { id: string; slug: string; titleFa: string }) => x.titleFa],
              ["articles", "Related articles", "articlesLight", base.relatedArticleIds, (x: { id: string; slug: string; titleFa: string }) => x.titleFa],
              ["products", "Related products", "productsLight", base.relatedProductIds, (x: { id: string; slug: string; nameFa: string }) => x.nameFa],
            ] as const).map(([key, label, lightKey, selectedIds, titleOf]) => (
              <div key={key} className="space-y-1.5">
                <Label className={labelCls}>{label}</Label>
                <Input
                  value={relationSearch[`links-${key}`] ?? ""}
                  onChange={(event) => setRelationSearch((current) => ({ ...current, [`links-${key}`]: event.target.value }))}
                  aria-label={`Search ${label}`}
                  placeholder="Search by name or slug…"
                  className="h-9 border-2 border-ink bg-cream font-mono text-xs"
                />
                <div className="flex flex-wrap gap-1.5">
                  {selectedIds.map((rid) => {
                    const item = (registries?.[lightKey] ?? []).find((x) => x.slug === rid || x.id === rid);
                    return (
                      <Badge key={rid} variant="neutral" size="sm" className="gap-1">
                        <span dir="rtl">{item ? titleOf(item as never) : rid}</span>
                        <button
                          type="button"
                          aria-label={`remove ${key} ${rid}`}
                          onClick={() =>
                            setBase((b) => ({ ...b, [`related${key[0].toUpperCase()}${key.slice(1)}Ids`]: (b as unknown as Record<string, string[]>)[`related${key[0].toUpperCase()}${key.slice(1)}Ids`].filter((x) => x !== rid) }))
                          }
                          className="ml-0.5 rounded-sm px-0.5 font-mono text-[10px] text-brand-deep hover:bg-brand/10"
                        >
                          ✕
                        </button>
                      </Badge>
                    );
                  })}
                  {selectedIds.length === 0 && <span className="font-mono text-[10px] text-ink-soft">none</span>}
                </div>
                <Select
                  onValueChange={(rid) => {
                    if (!rid) return;
                    setBase((b) => {
                      const field = `related${key[0].toUpperCase()}${key.slice(1)}Ids`;
                      const cur = (b as unknown as Record<string, string[]>)[field];
                      if (cur.includes(rid)) return b;
                      return { ...b, [field]: [...cur, rid] };
                    });
                    setRelationSearch((current) => ({ ...current, [`links-${key}`]: "" }));
                  }}
                  value=""
                >
                  <SelectTrigger className="h-9 w-full border-2 border-ink bg-cream font-mono text-xs">
                    <SelectValue placeholder="+ add…" />
                  </SelectTrigger>
                  <SelectContent className="max-h-60 border-2 border-ink font-mono text-xs">
                    {(registries?.[lightKey] ?? [])
                      .filter((x) => x.id !== initialRecipe.id && x.slug !== base.slug && !selectedIds.includes(x.slug) && !selectedIds.includes(x.id))
                      .filter((x) => `${titleOf(x as never)} ${x.slug}`.toLocaleLowerCase().includes((relationSearch[`links-${key}`] ?? "").trim().toLocaleLowerCase()))
                      .map((x) => (
                        <SelectItem key={x.id} value={x.slug}>{titleOf(x as never)}</SelectItem>
                      ))}
                  </SelectContent>
                </Select>
                {(relationSearch[`links-${key}`] ?? "").trim() && !(registries?.[lightKey] ?? []).some((x) => x.id !== initialRecipe.id && x.slug !== base.slug && !selectedIds.includes(x.slug) && !selectedIds.includes(x.id) && `${titleOf(x as never)} ${x.slug}`.toLocaleLowerCase().includes((relationSearch[`links-${key}`] ?? "").trim().toLocaleLowerCase())) && <p className="font-mono text-[10px] text-ink-soft">No matches.</p>}
              </div>
            ))}
            <RelatedToolsPicker
              selected={base.relatedToolIds}
              onChange={(relatedToolIds) => setBase((b) => ({ ...b, relatedToolIds }))}
            />
            <div className="border-t-2 border-line pt-3">
              <Button
                variant="outline"
                onClick={() => setDeleteOpen(true)}
                className="min-h-[38px] border-2 border-brand-deep bg-surface font-mono text-[10px] font-bold uppercase tracking-widest text-brand-deep hover:bg-brand/10"
              >
                <Trash2 className="mr-1 inline h-3.5 w-3.5" /> Delete recipe
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ── BUILDER ───────────────────────────────────────────── */}
      {tab === "BUILDER" && (
      <div role="tabpanel" id="editor-panel-builder" aria-labelledby="editor-tab-builder" className="contents">
        {selectedVariation && <label className="mb-4 block space-y-2 border-2 border-line bg-surface p-4 text-sm" dir="rtl">
          <span className="block font-bold">تعداد سروینگ این روایت / Variation servings</span>
          <Input type="number" min={1} max={9999} step={1} value={selectedVariation.servings ?? ""} placeholder={`پیش‌فرض دستور: ${initialRecipe.servings}`} onChange={(event) => patchVariation(selectedVariation.id, { servings: event.target.value === "" ? null : Number(event.target.value) })} className="max-w-xs" dir="ltr" />
          <span className="block text-xs text-ink-soft">کل مواد این روایت برای {selectedServings?.toLocaleString("fa-IR") ?? "—"} سروینگ است. تعداد قطعه با تعداد سروینگ یکی نیست.</span>
        </label>}
        {(builderSurfaceForVertical(base.verticalId) === "bakery" ? (
          /* R2b-1 — dedicated bakery surface (baker's-% physics, flour lock) */
          <BakeryBuilder
            recipeId={initialRecipe.id}
            verticalId={base.verticalId}
            servings={selectedServings}
            variations={variations}
            selectedId={selectedVariationId}
            onSelect={setSelectedVariationId}
            onPatch={patchVariation}
            onVariationsChange={(next) => setVariations(next)}
            registries={registries}
          />
        ) : builderSurfaceForVertical(base.verticalId) === "pastry" ? (
          /* R2b-2 — dedicated pastry surface (11-group palette, ratio
             readouts, MIX/BAKE language — no fermentation vocabulary) */
          <PastryBuilder
            recipeId={initialRecipe.id}
            verticalId={base.verticalId}
            servings={selectedServings}
            variations={variations}
            selectedId={selectedVariationId}
            onSelect={setSelectedVariationId}
            onPatch={patchVariation}
            onVariationsChange={(next) => setVariations(next)}
            registries={registries}
          />
        ) : builderSurfaceForVertical(base.verticalId) === "cooking" ? (
          /* R2b-3 — dedicated cooking surface (KITCHEN.FORMULA amount+unit,
             Σ WEIGHT / PER SERVING — zero dough math, zero ferment wording) */
          <CookingBuilder
            recipeId={initialRecipe.id}
            verticalId={base.verticalId}
            servings={selectedServings}
            prepMin={initialRecipe.prepMin}
            cookMin={initialRecipe.cookMin}
            variations={variations}
            selectedId={selectedVariationId}
            onSelect={setSelectedVariationId}
            onPatch={patchVariation}
            onVariationsChange={(next) => setVariations(next)}
            registries={registries}
          />
        ) : builderSurfaceForVertical(base.verticalId) === "health" ? (
          /* R2b-4 — dedicated health surface (CLINICAL.FORMULA, EU-14
             allergen alerts, dietary-conflict check, macro math — zero
             dough vocabulary, per the R2b-HF contract) */
          <HealthBuilder
            recipeId={initialRecipe.id}
            verticalId={base.verticalId}
            servings={selectedServings}
            recipeTagSlugs={base.tagSlugs}
            variations={variations}
            selectedId={selectedVariationId}
            onSelect={setSelectedVariationId}
            onPatch={patchVariation}
            onVariationsChange={(next) => setVariations(next)}
            registries={registries}
          />
        ) : builderSurfaceForVertical(base.verticalId) === "coffee" ? (
          /* R2b-5 — barista surface (PARTS × scale, brew readout from the
             family brewParamsJson — ratio language only, zero-proof) */
          <CoffeeBuilder
            recipeId={initialRecipe.id}
            verticalId={base.verticalId}
            brewParams={initialRecipe.brewParamsJson}
            variations={variations}
            selectedId={selectedVariationId}
            onSelect={setSelectedVariationId}
            onPatch={patchVariation}
            onVariationsChange={(next) => setVariations(next)}
            registries={registries}
          />
        ) : builderSurfaceForVertical(base.verticalId) === "drinks" ? (
          /* R2b-5 — mixology surface (same shared ratio core; SERVE readout
             from the family serveParamsJson — glass/ice/temp, zero-proof) */
          <DrinksBuilder
            recipeId={initialRecipe.id}
            verticalId={base.verticalId}
            serveParams={initialRecipe.serveParamsJson}
            variations={variations}
            selectedId={selectedVariationId}
            onSelect={setSelectedVariationId}
            onPatch={patchVariation}
            onVariationsChange={(next) => setVariations(next)}
            registries={registries}
          />
        ) : (
          /* R2b complete — all six verticals own dedicated surfaces.
             BreadBuilder REMAINS as the permanent fallback for unknown or
             future vertical ids (getBuilderConfig's bakery fallback pairs
             with it) and as the host of the legacy per-variation MEASURE.SYS
             form its extracted siblings inherited. */
          <BreadBuilder
            recipeId={initialRecipe.id}
            verticalId={base.verticalId}
            servings={selectedServings}
            variations={variations}
            selectedId={selectedVariationId}
            onSelect={setSelectedVariationId}
            onPatch={patchVariation}
            onVariationsChange={(next) => setVariations(next)}
            registries={registries}
          />
        ))}
      </div>
      )}

      {/* ── STEPS ─────────────────────────────────────────────── */}
      {tab === "STEPS" && (
        <div role="tabpanel" id="editor-panel-steps" aria-labelledby="editor-tab-steps" className="contents">
        <StepsWizard
          variations={variations}
          selectedId={selectedVariationId}
          onSelect={setSelectedVariationId}
          onPatch={patchVariation}
        />
        </div>
      )}

      {/* ── SEO ───────────────────────────────────────────────── */}
      {tab === "SEO" && (
        <div role="tabpanel" id="editor-panel-seo" aria-labelledby="editor-tab-seo" className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-3 surface-raised p-4">
            <h2 className="font-mono text-xs font-bold uppercase tracking-[0.2em]">SEO fields</h2>
            {([
              ["metaTitleFa", "Meta title (FA)", true],
              ["metaTitleEn", "Meta title (EN)", false],
              ["metaDescriptionFa", "Meta description (FA)", true],
              ["metaDescriptionEn", "Meta description (EN)", false],
            ] as const).map(([key, label, rtl]) => (
              <div key={key} className="space-y-1.5">
                <Label className={labelCls}>{label}</Label>
                {key.startsWith("metaDescription") ? (
                  <Textarea
                    dir={rtl ? "rtl" : "ltr"}
                    value={seo[key]}
                    onChange={(e) => setSeo((s) => ({ ...s, [key]: e.target.value }))}
                    className={cn("min-h-[60px] border-2 border-ink bg-cream text-sm", rtl && "text-right")}
                  />
                ) : (
                  <Input
                    dir={rtl ? "rtl" : "ltr"}
                    value={seo[key]}
                    onChange={(e) => setSeo((s) => ({ ...s, [key]: e.target.value }))}
                    className={cn(inputCls, rtl && "text-right")}
                  />
                )}
              </div>
            ))}
          </div>
          <div className="space-y-3 surface-raised p-4">
            <h2 className="font-mono text-xs font-bold uppercase tracking-[0.2em]">Google preview</h2>
            {(["fa", "en"] as const).map((loc) => (
              <div key={loc} className="space-y-1 rounded border-2 border-line bg-white p-3" dir={loc === "fa" ? "rtl" : "ltr"}>
                <p className={cn("text-[#1a0dab] text-lg leading-snug", loc === "fa" && "text-right")}>
                  {(loc === "fa" ? seo.metaTitleFa : seo.metaTitleEn).slice(0, 60) || (loc === "fa" ? base.titleFa : base.titleEn).slice(0, 60)}
                  {(loc === "fa" ? seo.metaTitleFa || base.titleFa : seo.metaTitleEn || base.titleEn).length > 60 ? "…" : ""}
                </p>
                <p className="font-mono text-xs text-[#006621]">byte.food › recipes › {base.slug}</p>
                <p className={cn("text-sm leading-snug text-[#545454]", loc === "fa" && "text-right")}>
                  {(loc === "fa" ? seo.metaDescriptionFa || base.descriptionFa : seo.metaDescriptionEn || base.descriptionEn).slice(0, 155)}
                  {(loc === "fa" ? seo.metaDescriptionFa || base.descriptionFa : seo.metaDescriptionEn || base.descriptionEn).length > 155 ? "…" : ""}
                </p>
              </div>
            ))}
            <p className="font-mono text-[10px] text-ink-soft">
              Empty meta falls back to title/description — the live snippet shows exactly that fallback.
            </p>
          </div>
        </div>
      )}

      {/* ── mode-switch confirm (Rail F2 — replaces window.confirm) ── */}
      <AlertDialog open={!!pendingModeSync} onOpenChange={(o) => !o && setPendingModeSync(null)}>
        <AlertDialogContent className="max-w-sm surface-raised" dir="ltr">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-mono text-sm font-bold uppercase tracking-widest">
              World changed — switch measure mode? <span dir="rtl">تغییر جهانی</span>
            </AlertDialogTitle>
            <AlertDialogDescription className="font-mono text-xs leading-relaxed text-ink-soft">
              {pendingModeSync?.filled} variation(s) have formula rows but use a different
              measure mode than «{pendingModeSync?.def}». Rows are ALWAYS preserved — this only
              changes how amounts are interpreted. Apply the new default?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="surface-raised-sm font-mono text-xs font-bold uppercase">
              Keep current modes
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                applyPendingModeSwitch();
              }}
              className="border-2 border-ink bg-brand font-mono text-xs font-bold uppercase text-surface shadow-hard-sm hover:bg-brand-deep"
            >
              Apply default
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ── delete confirm ───────────────────────────────────── */}
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent className="max-w-sm surface-raised" dir="ltr">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-mono text-sm font-bold uppercase tracking-widest">Delete recipe?</AlertDialogTitle>
            <AlertDialogDescription className="font-mono text-xs leading-relaxed text-ink-soft">
              «{base.titleFa}» and ALL its variations + formula rows are removed
              permanently (cascade). Public pages revalidate immediately.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="surface-raised-sm font-mono text-xs font-bold uppercase">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void doDelete();
              }}
              className="border-2 border-ink bg-brand font-mono text-xs font-bold uppercase text-surface shadow-hard-sm hover:bg-brand-deep"
            >
              Delete permanently
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function RelatedToolsPicker({
  selected,
  onChange,
}: {
  selected: string[];
  onChange: (slugs: string[]) => void;
}) {
  const [query, setQuery] = useState("");
  const tools = CALCULATORS.filter((tool) => tool.status === "live");
  const available = tools.filter((tool) =>
    !selected.includes(tool.slug) && `${tool.nameFa} ${tool.nameEn} ${tool.slug}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()),
  );
  return (
    <div className="space-y-1.5">
      <Label className="font-mono text-xs uppercase tracking-wider">Related tools</Label>
      <div className="flex flex-wrap gap-1.5">
        {selected.map((slug) => {
          const tool = tools.find((item) => item.slug === slug);
          return (
            <Badge key={slug} variant="neutral" size="sm" className="gap-1">
              <span dir="auto">{tool?.nameFa ?? slug}</span>
              <button type="button" aria-label={`remove related tool ${slug}`} onClick={() => onChange(selected.filter((item) => item !== slug))} className="ml-0.5 rounded-sm px-0.5 font-mono text-[10px] text-brand-deep hover:bg-brand/10">✕</button>
            </Badge>
          );
        })}
        {selected.length === 0 && <span className="font-mono text-[10px] text-ink-soft">none</span>}
      </div>
      <Input value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Search related tools" placeholder="Search active tools…" className="h-9 border-2 border-ink bg-cream font-mono text-xs" />
      <Select value="" onValueChange={(slug) => { if (slug && !selected.includes(slug)) onChange([...selected, slug]); setQuery(""); }}>
        <SelectTrigger className="h-9 w-full border-2 border-ink bg-cream font-mono text-xs"><SelectValue placeholder="+ add live tool…" /></SelectTrigger>
        <SelectContent className="max-h-60 border-2 border-ink font-mono text-xs">
          {available.map((tool) => (
            <SelectItem key={tool.slug} value={tool.slug}>{tool.nameFa} — {tool.nameEn}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      {query.trim() && available.length === 0 && <p className="font-mono text-[10px] text-ink-soft">No matches.</p>}
      <p className="font-mono text-[10px] leading-5 text-ink-soft">Only active tools can be selected. Selection order is preserved.</p>
    </div>
  );
}
