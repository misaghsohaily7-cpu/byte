"use client";
import { SecondaryVerticalPicker } from "@/components/recipe/secondary-vertical-picker";

/**
 * /admin/recipes/[id]/edit client shell (B3 + Delete Variation; split into
 * focused components in Rail 10):
 *
 *   edit-shared.tsx          types + parse helpers + field shells
 *   repeater-sections.tsx    the eight JSON-repeater sections
 *   brew-serve-panels.tsx    BREW.PARAMS + SERVE.PARAMS (bar surfaces)
 *   variation-section.tsx    variations list + create/delete round-trips
 *
 * This file owns state, dirty tracking (U), validation, and the PUT save
 * round-trip. PHASE 1.2 — extended recipe fields (servings/featured/
 * difficulty + the NUTRITION/EQUIPMENT/TIPS repeaters backed by the
 * nutritionJson / equipmentJson / tipsJson JSON columns); all JSON fields
 * parse defensively on mount (null/empty → empty repeater) and stringify
 * into the PUT body on save.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Save } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Surface } from "@/components/ui/surface";
import { buildEditSnapshot } from "@/lib/editor/edit-snapshot";
import { isHealthRecipe, type HealthCalorieSetting } from "@/lib/nutrition-policy-shared";
import { UndoStack, UNDO_STACK_MAX, type UndoBridge } from "@/lib/editor/undo-stack";
import { ImageUpload } from "@/components/admin/image-upload";
import type { AuthorOption } from "@/lib/repositories/users";
import type { CalculatorFormulaItem } from "@/hooks/use-nutrition-calculator";
import { computeRecipeNutrition } from "@/lib/recipe-nutrition";
import { effectiveServings } from "@/lib/recipe-portions";
import {
  CharMeter,
  overCap,
  CHAR_OVERFLOW_HINT,
} from "@/components/admin/field-affordances";
/* R1/P3 — vertical → builder section matrix (hidden ≠ unmounted) */
import { getBuilderConfig, type BuilderSection } from "@/lib/admin/vertical-builders";

import {
  BilingualGroup,
  CAPS,
  Field,
  parseJsonObject,
  parseRepeater,
  type BrewShape,
  type CareShape,
  type EquipmentRow,
  type FaqRow,
  type IngredientOption,
  type NutritionRow,
  type ScheduleRow,
  type ServeShape,
  type SubstitutionRow,
  type TagOption,
  type TempGuideRow,
  type TipRow,
  type TroubleshootRow,
  type VariationLite,
  type VerticalOption,
} from "./edit-shared";
import {
  NutritionSection,
  EquipmentSection,
  TipsSection,
  ScheduleSection,
  FaqSection,
  TroubleshootSection,
  TempGuideSection,
  SubstitutionsSection,
} from "./repeater-sections";
import { BrewParamsSection, ServeParamsSection } from "./brew-serve-panels";
import { VariationSection } from "./variation-section";
import { RelatedToolsChecklist } from "@/components/admin/related-tools-checklist";

export type RecipeEditData = {
  secondaryVerticalIds?: string[];
  id: string;
  slug: string;
  titleFa: string;
  titleEn: string;
  descriptionFa: string;
  descriptionEn: string;
  storyFaText: string;
  storyEnText: string;
  image: string;
  difficulty: string;
  prepMin: number;
  cookMin: number;
  // PHASE 1.2 — extended fields (JSON arrives as a raw string or null)
  servings: number;
  showFormulaCalculator: boolean;
  nutritionJson: string | null;
  equipmentJson: string | null;
  tipsJson: string | null;
  // T1 — rich content (JSON arrives as a raw string or null)
  restMin: number | null;
  videoUrl: string | null;
  faqJson: string | null;
  scheduleJson: string | null;
  careJson: string | null;
  // R1/P3 — vertical builder columns (raw JSON strings from the page)
  troubleshootingJson: string | null;
  tempGuideJson: string | null;
  substitutionsJson: string | null;
  brewParamsJson: string | null;
  serveParamsJson: string | null;
  safetyFa: string | null;
  safetyEn: string | null;
  whyWorksFa: string | null;
  whyWorksEn: string | null;
  featured: boolean;
  published: boolean;
  isPro: boolean;
  accessLevel: "public" | "club" | "pro";
  calorieAccess?: HealthCalorieSetting;
  defaultHealthCalorieAccess?: "pro" | "free";
  authorId: string | null;
  verticalId: string;
  category: string | null;
  tagSlugs: string[];
  relatedToolIds?: string[];
  metaTitleFa: string | null;
  metaTitleEn: string | null;
  metaDescriptionFa: string | null;
  metaDescriptionEn: string | null;
  variations: VariationLite[];
};

export function RecipeEditClient({
  recipe,
  authors,
  verticals,
  tags,
  ingredients,
  onDirtyChange,
  onHistoryBridge,
  onHistoryChange,
}: {
  recipe: RecipeEditData;
  authors: AuthorOption[];
  verticals: VerticalOption[];
  tags: TagOption[];
  /** PHASE 2 — registry ingredients (with nutrition per-100g inputs) */
  ingredients: IngredientOption[];
  /** U — reports dirty state to the shared EditorShell save-status badge */
  onDirtyChange?: (dirty: boolean) => void;
  onHistoryBridge?: (bridge: UndoBridge | null) => void;
  onHistoryChange?: () => void;
}) {
  const router = useRouter();
  const { toast } = useToast();

  /* U — dirty tracking: snapshot-diff of every editable field, reported to
     the shell badge; the clean baseline resets on a successful save. */
  const dirtyCbRef = useRef(onDirtyChange);

  const [authorId, setAuthorId] = useState(recipe.authorId ?? "");
  const [titleFa, setTitleFa] = useState(recipe.titleFa);
  const [titleEn, setTitleEn] = useState(recipe.titleEn);
  const [descriptionFa, setDescriptionFa] = useState(recipe.descriptionFa);
  const [descriptionEn, setDescriptionEn] = useState(recipe.descriptionEn);
  const [storyFa, setStoryFa] = useState(recipe.storyFaText);
  const [storyEn, setStoryEn] = useState(recipe.storyEnText);
  const [image, setImage] = useState(recipe.image);
  const [difficulty, setDifficulty] = useState(recipe.difficulty);
  const [prepMin, setPrepMin] = useState(String(recipe.prepMin));
  const [cookMin, setCookMin] = useState(String(recipe.cookMin));
  const [featured, setFeatured] = useState(recipe.featured);
  const [showFormulaCalculator, setShowFormulaCalculator] = useState(recipe.showFormulaCalculator ?? true);
  // U — publish state lives in the shared EditorShell (publish API owns it);
  // this island no longer reads or writes `published`.
  const [isPro, setIsPro] = useState(recipe.isPro);
  const [accessLevel, setAccessLevel] = useState<"public" | "club" | "pro">(recipe.accessLevel ?? (recipe.isPro ? "club" : "public"));
  const [calorieAccess, setCalorieAccess] = useState<HealthCalorieSetting>(recipe.calorieAccess ?? "default");
  const [verticalId, setVerticalId] = useState(recipe.verticalId);
  const [secondaryVerticalIds, setSecondaryVerticalIds] = useState<string[]>(recipe.secondaryVerticalIds ?? []);
  const [category, setCategory] = useState(recipe.category ?? "");
  const [selectedTags, setSelectedTags] = useState<Set<string>>(
    new Set(recipe.tagSlugs),
  );
  const [relatedToolIds, setRelatedToolIds] = useState<string[]>(recipe.relatedToolIds ?? []);
  const [metaTitleFa, setMetaTitleFa] = useState(recipe.metaTitleFa ?? "");
  const [metaTitleEn, setMetaTitleEn] = useState(recipe.metaTitleEn ?? "");
  const [metaDescriptionFa, setMetaDescriptionFa] = useState(
    recipe.metaDescriptionFa ?? "",
  );
  const [metaDescriptionEn, setMetaDescriptionEn] = useState(
    recipe.metaDescriptionEn ?? "",
  );

  /* PHASE 1.2 — extended fields. Servings defaults to 4; the three
     repeaters parse the raw JSON defensively (null/empty/garbage → []). */
  const [servings, setServings] = useState(String(recipe.servings ?? 4));
  const [nutrition, setNutrition] = useState<NutritionRow[]>(
    parseRepeater<NutritionRow>(recipe.nutritionJson),
  );
  const [equipment, setEquipment] = useState<EquipmentRow[]>(
    parseRepeater<EquipmentRow>(recipe.equipmentJson),
  );
  const [tips, setTips] = useState<TipRow[]>(parseRepeater<TipRow>(recipe.tipsJson));

  /* T1 — rich content state (JSON repeaters parse defensively) */
  const [restMin, setRestMin] = useState(recipe.restMin == null ? "" : String(recipe.restMin));
  const [videoUrl, setVideoUrl] = useState(recipe.videoUrl ?? "");
  const [safetyFa, setSafetyFa] = useState(recipe.safetyFa ?? "");
  const [safetyEn, setSafetyEn] = useState(recipe.safetyEn ?? "");
  const [whyWorksFa, setWhyWorksFa] = useState(recipe.whyWorksFa ?? "");
  const [whyWorksEn, setWhyWorksEn] = useState(recipe.whyWorksEn ?? "");
  const [faq, setFaq] = useState<FaqRow[]>(parseRepeater<FaqRow>(recipe.faqJson));
  const [schedule, setSchedule] = useState<ScheduleRow[]>(
    parseRepeater<ScheduleRow>(recipe.scheduleJson),
  );
  const [care, setCare] = useState<CareShape>(parseJsonObject<CareShape>(recipe.careJson) ?? {});
  /* R1/P3 — vertical builder state. Every panel stays MOUNTED (hidden via
     the `hidden` attribute when its vertical doesn't use it) so switching
     vertical never destroys typed rows. */
  const [troubleshoot, setTroubleshoot] = useState<TroubleshootRow[]>(
    parseRepeater<TroubleshootRow>(recipe.troubleshootingJson),
  );
  const [tempGuide, setTempGuide] = useState<TempGuideRow[]>(
    parseRepeater<TempGuideRow>(recipe.tempGuideJson),
  );
  const [subs, setSubs] = useState<SubstitutionRow[]>(
    parseRepeater<SubstitutionRow>(recipe.substitutionsJson),
  );
  const [brew, setBrew] = useState<BrewShape>(
    parseJsonObject<BrewShape>(recipe.brewParamsJson) ?? {},
  );
  const [serve, setServe] = useState<ServeShape>(
    parseJsonObject<ServeShape>(recipe.serveParamsJson) ?? {},
  );
  const builderCfg = getBuilderConfig(verticalId);
  const cfgHas = (s: BuilderSection) => builderCfg.sections.includes(s);
  // TIMES.SYS — computed TOTAL = prep + cook + rest (shown when any is set)
  const totalTime = useMemo(() => {
    const p = Number(prepMin) || 0;
    const c = Number(cookMin) || 0;
    const r = Number(restMin) || 0;
    const total = p + c + r;
    return p + c + r > 0 ? total : null;
  }, [prepMin, cookMin, restMin]);

  /* ── PHASE 2 — live nutrition calculator (client-side only, no DB writes) ── */
  const [lastCalc, setLastCalc] = useState<{ kcal: string; signature: string } | null>(null);

  // Nutrition belongs to one variation, never the sum of alternative recipes.
  const nutritionVariation = recipe.variations[0];
  const formulaItems = useMemo<CalculatorFormulaItem[]>(
    () => recipe.variations[0]?.formula ?? [],
    [recipe.variations],
  );
  const formulaSignature = useMemo(() => JSON.stringify(formulaItems), [formulaItems]);
  const servingsNum = effectiveServings(nutritionVariation ?? {}, { servings: Number(servings) }) ?? 4;
  const calculate = useMemo(() => () => {
    const result = computeRecipeNutrition({
      measureMode: nutritionVariation?.measureMode ?? "standard", servings: servingsNum,
      targetPieces: nutritionVariation?.targetPieces ?? 1,
      targetWeightPerPieceG: nutritionVariation?.targetWeightPerPieceG ?? 100,
      rows: formulaItems, facts: ingredients,
    });
    const per = result.perServing;
    const values = [["Calories", result.coverage.covered > 0 ? per?.kcal : null, "kcal"], ["Protein", per?.proteinG, "g"], ["Carbs", per?.carbsG, "g"], ["Fat", per?.fatG, "g"], ["Fiber", per?.fiberG, "g"]] as const;
    return { rows: values.flatMap(([label, value, unit]) => value == null ? [] : [{ label, amount: String(value), unit, dailyValue: "" }]), missing: result.skipped };
  }, [nutritionVariation, servingsNum, formulaItems, ingredients]);

  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<{ titleFa?: string; titleEn?: string }>({});

  /* U — dirty snapshot: every editable field EXCEPT publish (shell-owned)
     and transient UI state (saving / new-variation form / calculator).
     Rail F3 — memoized: the ~30-field stringify ONLY recomputes when one of
     the actual editor slices changes, never on unrelated renders (the
     builder is pure and unit-tested in edit-snapshot.test.ts). */
  const snapshot = useMemo(
    () =>
      buildEditSnapshot({
        authorId,
        titleFa,
        titleEn,
        descriptionFa,
        descriptionEn,
        storyFa,
        storyEn,
        image,
        difficulty,
        prepMin,
        cookMin,
        featured,
        showFormulaCalculator,
        isPro,
        accessLevel,
        calorieAccess,
        verticalId,
        secondaryVerticalIds,
        category,
        selectedTags,
        relatedToolIds,
        metaTitleFa,
        metaTitleEn,
        metaDescriptionFa,
        metaDescriptionEn,
        servings,
        nutrition,
        equipment,
        tips,
        restMin,
        videoUrl,
        safetyFa,
        safetyEn,
        whyWorksFa,
        whyWorksEn,
        faq,
        schedule,
        care,
        troubleshoot,
        tempGuide,
        subs,
        brew,
        serve,
      }),
    [
      authorId,
      titleFa,
      titleEn,
      descriptionFa,
      descriptionEn,
      storyFa,
      storyEn,
      image,
      difficulty,
      prepMin,
      cookMin,
      featured,
      showFormulaCalculator,
      isPro,
      accessLevel,
      calorieAccess,
      verticalId,
      secondaryVerticalIds,
      category,
      selectedTags,
      relatedToolIds,
      metaTitleFa,
      metaTitleEn,
      metaDescriptionFa,
      metaDescriptionEn,
      servings,
      nutrition,
      equipment,
      tips,
      restMin,
      videoUrl,
      safetyFa,
      safetyEn,
      whyWorksFa,
      whyWorksEn,
      faq,
      schedule,
      care,
      troubleshoot,
      tempGuide,
      subs,
      brew,
      serve,
    ],
  );
  const snapshotRef = useRef(snapshot);
  const cleanRef = useRef(snapshot);
  const familyHistoryRef = useRef(new UndoStack(UNDO_STACK_MAX));
  const familyRedoRef = useRef<string[]>([]);
  const previousSnapshotRef = useRef(snapshot);
  const restoringHistoryRef = useRef(false);
  const historyCallbackRef = useRef(onHistoryChange);
  const bridgeCallbackRef = useRef(onHistoryBridge);
  useEffect(() => {
    dirtyCbRef.current = onDirtyChange;
    snapshotRef.current = snapshot;
    historyCallbackRef.current = onHistoryChange;
    bridgeCallbackRef.current = onHistoryBridge;
  }, [onDirtyChange, snapshot, onHistoryChange, onHistoryBridge]);

  function restoreFamilySnapshot(json: string) {
    const value = JSON.parse(json) as Record<string, unknown>;
    restoringHistoryRef.current = true;
    setAuthorId(String(value.authorId ?? ""));
    setTitleFa(String(value.titleFa ?? ""));
    setTitleEn(String(value.titleEn ?? ""));
    setDescriptionFa(String(value.descriptionFa ?? ""));
    setDescriptionEn(String(value.descriptionEn ?? ""));
    setStoryFa(String(value.storyFa ?? ""));
    setStoryEn(String(value.storyEn ?? ""));
    setImage(String(value.image ?? ""));
    setDifficulty(String(value.difficulty ?? "medium"));
    setPrepMin(String(value.prepMin ?? "0"));
    setCookMin(String(value.cookMin ?? "0"));
    setFeatured(Boolean(value.featured));
    setShowFormulaCalculator(value.showFormulaCalculator !== false);
    setIsPro(Boolean(value.isPro));
    setAccessLevel(value.accessLevel === "club" || value.accessLevel === "pro" ? value.accessLevel : (value.isPro ? "club" : "public"));
    setCalorieAccess(
      value.calorieAccess === "free" || value.calorieAccess === "pro" || value.calorieAccess === "hidden"
        ? value.calorieAccess
        : "default",
    );
    setVerticalId(String(value.verticalId ?? ""));
    setSecondaryVerticalIds(Array.isArray(value.secondaryVerticalIds) ? value.secondaryVerticalIds as string[] : []);
    setCategory(String(value.category ?? ""));
    setSelectedTags(new Set(Array.isArray(value.tags) ? value.tags.map(String) : []));
    setRelatedToolIds(Array.isArray(value.relatedToolIds) ? value.relatedToolIds.map(String) : []);
    setMetaTitleFa(String(value.metaTitleFa ?? ""));
    setMetaTitleEn(String(value.metaTitleEn ?? ""));
    setMetaDescriptionFa(String(value.metaDescriptionFa ?? ""));
    setMetaDescriptionEn(String(value.metaDescriptionEn ?? ""));
    setServings(String(value.servings ?? "4"));
    setNutrition(Array.isArray(value.nutrition) ? value.nutrition as NutritionRow[] : []);
    setEquipment(Array.isArray(value.equipment) ? value.equipment as EquipmentRow[] : []);
    setTips(Array.isArray(value.tips) ? value.tips as TipRow[] : []);
    setRestMin(String(value.restMin ?? ""));
    setVideoUrl(String(value.videoUrl ?? ""));
    setSafetyFa(String(value.safetyFa ?? ""));
    setSafetyEn(String(value.safetyEn ?? ""));
    setWhyWorksFa(String(value.whyWorksFa ?? ""));
    setWhyWorksEn(String(value.whyWorksEn ?? ""));
    setFaq(Array.isArray(value.faq) ? value.faq as FaqRow[] : []);
    setSchedule(Array.isArray(value.schedule) ? value.schedule as ScheduleRow[] : []);
    setCare((value.care && typeof value.care === "object" ? value.care : {}) as CareShape);
    setTroubleshoot(Array.isArray(value.troubleshoot) ? value.troubleshoot as TroubleshootRow[] : []);
    setTempGuide(Array.isArray(value.tempGuide) ? value.tempGuide as TempGuideRow[] : []);
    setSubs(Array.isArray(value.subs) ? value.subs as SubstitutionRow[] : []);
    setBrew((value.brew && typeof value.brew === "object" ? value.brew : {}) as BrewShape);
    setServe((value.serve && typeof value.serve === "object" ? value.serve : {}) as ServeShape);
  }

  const undoFamily = () => {
    familyRedoRef.current.push(snapshotRef.current);
    const previous = familyHistoryRef.current.undo();
    if (previous) restoreFamilySnapshot(previous.snapshot);
    else familyRedoRef.current.pop();
    historyCallbackRef.current?.();
  };
  const redoFamily = () => {
    const forward = familyRedoRef.current.pop();
    if (forward) {
      familyHistoryRef.current.redo();
      restoreFamilySnapshot(forward);
    }
    historyCallbackRef.current?.();
  };

  useEffect(() => {
    bridgeCallbackRef.current?.({
      undo: undoFamily,
      redo: redoFamily,
      canUndo: () => familyHistoryRef.current.canUndo(),
      canRedo: () => familyRedoRef.current.length > 0,
      lastLabel: () => familyHistoryRef.current.lastLabel(),
    });
    return () => bridgeCallbackRef.current?.(null);
  }, []);

  useEffect(() => {
    if (restoringHistoryRef.current) {
      restoringHistoryRef.current = false;
      previousSnapshotRef.current = snapshot;
      historyCallbackRef.current?.();
      return;
    }
    if (previousSnapshotRef.current !== snapshot) {
      familyHistoryRef.current.push(previousSnapshotRef.current, "Family fields edit");
      familyRedoRef.current = [];
      previousSnapshotRef.current = snapshot;
      historyCallbackRef.current?.();
    }
  }, [snapshot]);

  useEffect(() => {
    dirtyCbRef.current?.(snapshot !== cleanRef.current);
  }, [snapshot]);

  function toggleTag(slug: string) {
    setSelectedTags((prev) => {
      const next = new Set(prev);
      if (next.has(slug)) next.delete(slug);
      else next.add(slug);
      return next;
    });
  }

  function validate(): boolean {
    const e: { titleFa?: string; titleEn?: string } = {};
    if (titleFa.trim().length < 2) e.titleFa = "required (min 2 chars)";
    if (titleEn.trim().length < 2) e.titleEn = "required (min 2 chars)";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function onSave() {
    if (saving) return;
    /* D2 — courtesy char-limit block (server zod stays THE boundary). */
    if (
      overCap([
        { value: titleFa, max: CAPS.title },
        { value: titleEn, max: CAPS.title },
        { value: descriptionFa, max: CAPS.description },
        { value: descriptionEn, max: CAPS.description },
        { value: metaTitleFa, max: CAPS.metaTitle },
        { value: metaTitleEn, max: CAPS.metaTitle },
        { value: metaDescriptionFa, max: CAPS.metaDescription },
        { value: metaDescriptionEn, max: CAPS.metaDescription },
      ])
    ) {
      toast({ title: "Too long", description: CHAR_OVERFLOW_HINT, variant: "destructive" });
      return;
    }
    if (!validate()) {
      toast({
        title: "Validation failed",
        description: "Both titles are required (min 2 chars).",
        variant: "destructive",
      });
      return;
    }
    setSaving(true);
    const savingSnapshot = snapshotRef.current;
    /* R1/P3 — "" → null (clear); garbage numerics also clear (server zod
       would 400 them, client is the courtesy layer). */
    const numOrNull = (v: unknown): number | null => {
      const t = typeof v === "number" ? String(v) : String(v ?? "").trim();
      if (t === "") return null;
      const n = Number(t);
      return Number.isFinite(n) ? n : null;
    };
    try {
      const res = await fetch(`/api/admin/recipes/${encodeURIComponent(recipe.slug)}/edit`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          titleFa: titleFa.trim(),
          titleEn: titleEn.trim(),
          descriptionFa,
          descriptionEn,
          storyFa,
          storyEn,
          image,
          difficulty,
          prepMin: Number(prepMin) || 0,
          cookMin: Number(cookMin) || 0,
          // PHASE 1.2 — extended fields. Empty optionals → null; arrays are
          // sent in full (the API validates per-row shapes).
          servings: Math.max(1, Number(servings) || 4),
          showFormulaCalculator,
          nutritionJson: nutrition.map((r) => ({
            label: r.label.trim(),
            amount: r.amount.trim(),
            unit: r.unit.trim(),
            dailyValue: r.dailyValue?.trim() || null,
          })),
          equipmentJson: equipment.map((r) => ({
            name: r.name.trim(),
            link: r.link?.trim() || null,
            image: r.image?.trim() || null,
          })),
          tipsJson: tips.map((r) => ({
            text_fa: r.text_fa.trim(),
            text_en: r.text_en.trim(),
            is_pro_tip: Boolean(r.is_pro_tip),
          })),
          // T1 — rich content. Empty optionals → null (clears the field);
          // CARE drops fully-empty keys so a half-filled block stays tidy.
          restMin: restMin.trim() === "" ? null : Math.max(0, Number(restMin) || 0),
          videoUrl: videoUrl.trim() || null,
          safetyFa: safetyFa.trim() || null,
          safetyEn: safetyEn.trim() || null,
          whyWorksFa: whyWorksFa.trim() || null,
          whyWorksEn: whyWorksEn.trim() || null,
          careJson: {
            storage_fa: care.storage_fa?.trim() || null,
            storage_en: care.storage_en?.trim() || null,
            reheat_fa: care.reheat_fa?.trim() || null,
            reheat_en: care.reheat_en?.trim() || null,
            freeze_fa: care.freeze_fa?.trim() || null,
            freeze_en: care.freeze_en?.trim() || null,
          },
          scheduleJson: schedule.map((r) => ({
            title_fa: r.title_fa.trim(),
            title_en: r.title_en.trim(),
            desc_fa: r.desc_fa?.trim() || null,
            desc_en: r.desc_en?.trim() || null,
          })),
          faqJson: faq.map((r) => ({
            q_fa: r.q_fa.trim(),
            q_en: r.q_en.trim(),
            a_fa: r.a_fa.trim(),
            a_en: r.a_en.trim(),
          })),
          /* R1/P3 — vertical builders. Hidden sections are sent as stored
             (never destroyed by a vertical switch); blank rows self-prune
             server-side before validation. */
          troubleshootingJson: troubleshoot.map((r) => ({
            problem_fa: r.problem_fa.trim(),
            problem_en: r.problem_en.trim(),
            cause_fa: r.cause_fa.trim() || null,
            cause_en: r.cause_en.trim() || null,
            fix_fa: r.fix_fa.trim() || null,
            fix_en: r.fix_en.trim() || null,
          })),
          tempGuideJson: tempGuide.map((r) => ({
            stage_fa: r.stage_fa.trim(),
            stage_en: r.stage_en.trim(),
            temp: r.temp.trim() || null,
            note_fa: r.note_fa?.trim() || null,
            note_en: r.note_en?.trim() || null,
          })),
          substitutionsJson: subs.map((r) => ({
            ingredient_fa: r.ingredient_fa.trim(),
            ingredient_en: r.ingredient_en.trim(),
            substitute_fa: r.substitute_fa.trim() || null,
            substitute_en: r.substitute_en.trim() || null,
            ratio_fa: r.ratio_fa?.trim() || null,
            ratio_en: r.ratio_en?.trim() || null,
            note_fa: r.note_fa?.trim() || null,
            note_en: r.note_en?.trim() || null,
          })),
          brewParamsJson: {
            temp_c: numOrNull(brew.temp_c),
            time_min: numOrNull(brew.time_min),
            grind_fa: brew.grind_fa?.trim() || null,
            grind_en: brew.grind_en?.trim() || null,
            ratio_label: brew.ratio_label?.trim() || null,
          },
          serveParamsJson: {
            glass_fa: serve.glass_fa?.trim() || null,
            glass_en: serve.glass_en?.trim() || null,
            ...(serve.ice ? { ice: true } : {}),
            serve_temp:
              serve.serve_temp === "hot" || serve.serve_temp === "cold" || serve.serve_temp === "iced"
                ? serve.serve_temp
                : null,
            note_fa: serve.note_fa?.trim() || null,
            note_en: serve.note_en?.trim() || null,
          },
          featured,
          isPro,
          accessLevel,
          ...(isHealthRecipe(verticalId, secondaryVerticalIds) ? { calorieAccess } : {}),
          authorId: authorId || null,
          verticalId,
          secondaryVerticalIds: secondaryVerticalIds.filter((id) => id !== verticalId),
          category: category.trim() || null,
          tagSlugs: [...selectedTags],
          relatedToolIds,
          metaTitleFa: metaTitleFa.trim() || null,
          metaTitleEn: metaTitleEn.trim() || null,
          metaDescriptionFa: metaDescriptionFa.trim() || null,
          metaDescriptionEn: metaDescriptionEn.trim() || null,
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok || payload.error) {
        throw new Error(payload.error ?? String(res.status));
      }
      toast({
        title: "Saved",
        description: `${recipe.slug} updated — public pages revalidated.`,
      });
      router.refresh();
      cleanRef.current = savingSnapshot;
      dirtyCbRef.current?.(snapshotRef.current !== savingSnapshot);
    } catch (err) {
      toast({
        title: "Save failed",
        description:
          err instanceof Error && err.message === "forbidden"
            ? "Your role cannot edit recipes."
            : "The recipe was NOT saved — try again.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  }

  /* PHASE 1.2 — repeater row ops. `update` merges by index; clearing the
     last remaining row empties the array (saved as null → field cleared). */
  function updateNutrition(i: number, patch: Partial<NutritionRow>) {
    setNutrition((rows) => rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  }
  function addNutritionRow() {
    setNutrition((rows) => [...rows, { label: "", amount: "", unit: "", dailyValue: null }]);
  }
  function removeNutritionRow(i: number) {
    setNutrition((rows) => rows.filter((_, idx) => idx !== i));
  }

  function updateEquipmentRow(i: number, patch: Partial<EquipmentRow>) {
    setEquipment((rows) => rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  }
  function addEquipmentRow() {
    setEquipment((rows) => [...rows, { name: "", link: null, image: null }]);
  }
  function removeEquipmentRow(i: number) {
    setEquipment((rows) => rows.filter((_, idx) => idx !== i));
  }

  function updateTipRow(i: number, patch: Partial<TipRow>) {
    setTips((rows) => rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  }
  function addTipRow() {
    setTips((rows) => [...rows, { text_fa: "", text_en: "", is_pro_tip: false }]);
  }
  function removeTipRow(i: number) {
    setTips((rows) => rows.filter((_, idx) => idx !== i));
  }

  /* T1 — FAQ / SCHEDULE repeater row ops (same merge-by-index pattern) */
  function updateFaqRow(i: number, patch: Partial<FaqRow>) {
    setFaq((rows) => rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  }
  function addFaqRow() {
    setFaq((rows) => [...rows, { q_fa: "", q_en: "", a_fa: "", a_en: "" }]);
  }
  function removeFaqRow(i: number) {
    setFaq((rows) => rows.filter((_, idx) => idx !== i));
  }

  function updateScheduleRow(i: number, patch: Partial<ScheduleRow>) {
    setSchedule((rows) => rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  }
  function addScheduleRow() {
    setSchedule((rows) => [...rows, { title_fa: "", title_en: "", desc_fa: null, desc_en: null }]);
  }
  function removeScheduleRow(i: number) {
    setSchedule((rows) => rows.filter((_, idx) => idx !== i));
  }

  /* R1/P3 — builder repeater + panel ops (same merge-by-index pattern) */
  function updateTroubleshootRow(i: number, patch: Partial<TroubleshootRow>) {
    setTroubleshoot((rows) => rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  }
  function addTroubleshootRow() {
    setTroubleshoot((rows) => [...rows, { problem_fa: "", problem_en: "", cause_fa: "", cause_en: "", fix_fa: "", fix_en: "" }]);
  }
  function removeTroubleshootRow(i: number) {
    setTroubleshoot((rows) => rows.filter((_, idx) => idx !== i));
  }

  function updateTempGuideRow(i: number, patch: Partial<TempGuideRow>) {
    setTempGuide((rows) => rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  }
  function addTempGuideRow() {
    setTempGuide((rows) => [...rows, { stage_fa: "", stage_en: "", temp: "", note_fa: null, note_en: null }]);
  }
  function removeTempGuideRow(i: number) {
    setTempGuide((rows) => rows.filter((_, idx) => idx !== i));
  }

  function updateSubRow(i: number, patch: Partial<SubstitutionRow>) {
    setSubs((rows) => rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  }
  function addSubRow() {
    setSubs((rows) => [...rows, { ingredient_fa: "", ingredient_en: "", substitute_fa: "", substitute_en: "", ratio_fa: null, ratio_en: null, note_fa: null, note_en: null }]);
  }
  function removeSubRow(i: number) {
    setSubs((rows) => rows.filter((_, idx) => idx !== i));
  }
  function patchBrew(patch: Partial<BrewShape>) {
    setBrew((b) => ({ ...b, ...patch }));
  }
  function patchServe(patch: Partial<ServeShape>) {
    setServe((s) => ({ ...s, ...patch }));
  }

  /**
   * PHASE 2 — compute nutrition from the formula rows (client-side, no DB
   * write): converts each row to grams via the UNITS registry, scales the
   * ingredient's per-100g values, sums, divides by servings. Manual
   * NUTRITION.SYS rows are preserved — applying always asks first, and the
   * values stay hand-editable afterwards (plain repeater state).
   */
  const calculateNutritionFromIngredients = useMemo(
    () => () => {
      const { rows, missing } = calculate();
      const kcal = rows[0]?.amount ?? "0";
      if (missing.length > 0) {
        toast({
          title: "Ingredients missing nutrition data",
          description: `${missing.length} ingredient(s) skipped: ${missing.slice(0, 4).join(", ")}${missing.length > 4 ? "…" : ""}`,
          variant: "destructive",
        });
      }
      toast({
        title: `Calculated ${kcal} kcal per serving`,
        description: `${nutritionVariation?.nameEn ?? "Default variation"} · ${formulaItems.length} formula row(s) · ${servingsNum} servings`,
      });
      // preserve manual edits — ask before overwriting filled rows
      if (nutrition.length > 0 && !confirm(`Apply to NUTRITION.SYS? This replaces the current ${nutrition.length} row(s).`)) {
        setLastCalc({ kcal, signature: formulaSignature });
        return;
      }
      setNutrition(rows.map((r) => ({ label: r.label, amount: r.amount, unit: r.unit, dailyValue: r.dailyValue })));
      setLastCalc({ kcal, signature: formulaSignature });
    },
    [calculate, formulaItems.length, formulaSignature, nutrition.length, nutritionVariation?.nameEn, servingsNum, toast],
  );

  return (
    <div className="space-y-6" data-number-locale="latin">
      {/* ---- basics ---- */}
      <Surface variant="raised" asChild className="space-y-4 p-4">
        <section>
          <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
            BASICS.SYS
          </p>
        <BilingualGroup
          fa="Title"
          en="Title"
          required
          faNode={
            <>
              <Input
                value={titleFa}
                onChange={(e) => setTitleFa(e.target.value)}
                dir="rtl"
                required
                aria-invalid={Boolean(errors.titleFa)}
              />
              <CharMeter value={titleFa} max={CAPS.title} />
              {errors.titleFa && (
                <span className="font-mono text-[9px] font-bold text-brand">{errors.titleFa}</span>
              )}
            </>
          }
          enNode={
            <>
              <Input
                value={titleEn}
                onChange={(e) => setTitleEn(e.target.value)}
                dir="ltr"
                required
                aria-invalid={Boolean(errors.titleEn)}
              />
              <CharMeter value={titleEn} max={CAPS.title} />
              {errors.titleEn && (
                <span className="font-mono text-[9px] font-bold text-brand">{errors.titleEn}</span>
              )}
            </>
          }
        />
        <BilingualGroup
          fa="Description"
          en="Description"
          faNode={
            <>
              <Textarea
                value={descriptionFa}
                onChange={(e) => setDescriptionFa(e.target.value)}
                dir="rtl"
                rows={3}
              />
              <CharMeter value={descriptionFa} max={CAPS.description} />
            </>
          }
          enNode={
            <>
              <Textarea
                value={descriptionEn}
                onChange={(e) => setDescriptionEn(e.target.value)}
                dir="ltr"
                rows={3}
              />
              <CharMeter value={descriptionEn} max={CAPS.description} />
            </>
          }
        />
        <BilingualGroup
          fa="Story"
          en="Story"
          faNode={
            <Textarea
              value={storyFa}
              onChange={(e) => setStoryFa(e.target.value)}
              dir="rtl"
              rows={6}
              className="font-mono text-xs"
              placeholder="plain text · blank line = new story paragraph"
            />
          }
          enNode={
            <Textarea
              value={storyEn}
              onChange={(e) => setStoryEn(e.target.value)}
              dir="ltr"
              rows={6}
              className="font-mono text-xs"
              placeholder="plain text · blank line = new story paragraph"
            />
          }
        />
        <div className="grid gap-4 md:grid-cols-3">
          <div className="min-w-0">
            <ImageUpload value={image} onChange={setImage} label="Image" />
          </div>
          <Field label="Difficulty (legacy)" hint="kept in sync — new options in META.SYS below">
            <Select value={difficulty} onValueChange={setDifficulty}>
              <SelectTrigger dir="ltr">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="easy">Easy</SelectItem>
                <SelectItem value="medium">Medium</SelectItem>
                <SelectItem value="advanced">Advanced</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="ورتیکال اصلی / Primary vertical">
            <Select value={verticalId} onValueChange={setVerticalId}>
              <SelectTrigger dir="ltr">
                <SelectValue placeholder="select vertical" />
              </SelectTrigger>
              <SelectContent>
                {verticals.map((v) => (
                  <SelectItem key={v.id} value={v.id}>
                    {v.nameEn} / {v.nameFa}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <SecondaryVerticalPicker verticals={verticals} primary={verticalId} value={secondaryVerticalIds} onChange={setSecondaryVerticalIds} />
          <Field label="Prep (min)">
            <Input
              type="number"
              min={0}
              value={prepMin}
              onChange={(e) => setPrepMin(e.target.value)}
              dir="ltr"
            />
          </Field>
          <Field label="Category" hint="raw taxonomy string — hierarchical links later">
            <Input value={category} onChange={(e) => setCategory(e.target.value)} dir="ltr" />
          </Field>
        </div>
        <Surface variant="flat" className="flex items-center justify-between gap-4 bg-surface-dim p-4">
          <div className="min-w-0">
            <p id="formula-calculator-label" className="text-sm font-bold">نمایش فرمول و ماشین‌حساب / Show formula & calculator</p>
            <p id="formula-calculator-help" className="mt-1 text-xs leading-5 text-ink-soft">
              برای دستورهایی مثل سوپ خاموشش کنید؛ فهرست سادهٔ مواد لازم همچنان نمایش داده می‌شود.
            </p>
          </div>
          <Switch
            checked={showFormulaCalculator}
            onCheckedChange={setShowFormulaCalculator}
            aria-labelledby="formula-calculator-label"
            aria-describedby="formula-calculator-help"
          />
        </Surface>
        </section>
      </Surface>

      {/* ---- times (T1) — cook input lives here now; prep stays in BASICS ---- */}
      <Surface variant="raised" asChild className="p-4">
        <section>
          <p className="mb-4 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
            TIMES.SYS
          </p>
          <div className="grid gap-4 md:grid-cols-3">
            <Field label="Prep (min)" hint="edited in BASICS.SYS above">
              <Input value={prepMin} disabled dir="ltr" className="opacity-60" readOnly />
            </Field>
            <Field label="پخت / Cook (min)">
              <Input
                type="number"
                min={0}
                value={cookMin}
                onChange={(e) => setCookMin(e.target.value)}
                dir="ltr"
              />
            </Field>
            <Field label="استراحت / Rest (min)" hint="proofing / chilling / cooling">
              <Input
                type="number"
                min={0}
                value={restMin}
                onChange={(e) => setRestMin(e.target.value)}
                dir="ltr"
              />
            </Field>
          </div>
          {totalTime !== null && (
            <p className="mt-3 flex flex-wrap items-center gap-2">
              <Badge variant="mustard" size="sm" className="font-mono uppercase tracking-widest">
                TOTAL = {totalTime} MIN
              </Badge>
              <span className="font-mono text-[9px] uppercase tracking-wider text-ink-soft">
                prep + cook + rest · مجموع زمان‌ها
              </span>
            </p>
          )}
        </section>
      </Surface>

      {/* ---- meta (PHASE 1.2) ---- */}
      <Surface variant="raised" asChild className="p-4">
        <section>
          <p className="mb-4 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
            META.SYS
          </p>
          <div className="grid gap-4 md:grid-cols-3">
            <Field label="سروینگ پیش‌فرض / Default servings" hint="Fallback for variations without their own serving count; set each variation in its editor.">
              <Input
                type="number"
                min={1}
                max={9999}
                value={servings}
                onChange={(e) => setServings(e.target.value)}
                dir="ltr"
              />
            </Field>
            <Field label="Difficulty">
              <Select value={difficulty} onValueChange={setDifficulty}>
                <SelectTrigger dir="ltr">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="easy">Beginner</SelectItem>
                  <SelectItem value="medium">Intermediate</SelectItem>
                  <SelectItem value="advanced">Advanced</SelectItem>
                  <SelectItem value="professional">Professional</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <label className="flex cursor-pointer items-center gap-3 self-end">
              <Switch checked={featured} onCheckedChange={setFeatured} />
              <span className="font-mono text-[11px] font-bold uppercase tracking-widest">
                Featured (spotlight)
              </span>
            </label>
          </div>
          {isHealthRecipe(verticalId, secondaryVerticalIds) && (
            <div className="mt-4 grid gap-3 border-t border-line pt-4 md:grid-cols-2">
              <Field
                label="کالری‌شماری بخش سلامتی / Health calorie access"
                hint="سایر بخش‌ها کالری نمایش نمی‌دهند؛ برای دستورهای سلامتی می‌توانید پیش‌فرض پرو را رایگان یا مخفی کنید."
              >
                <Select
                  value={calorieAccess}
                  onValueChange={(value) => setCalorieAccess(value as HealthCalorieSetting)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="default">
                      پیش‌فرض تنظیمات ({recipe.defaultHealthCalorieAccess === "free" ? "رایگان برای همه" : "فقط اعضای پرو"})
                    </SelectItem>
                    <SelectItem value="free">رایگان برای همه / Free for everyone</SelectItem>
                    <SelectItem value="pro">فقط اعضای پرو / Pro members only</SelectItem>
                    <SelectItem value="hidden">مخفی برای این دستور / Hidden</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </div>
          )}
        </section>
      </Surface>

      <NutritionSection
        visible={cfgHas("NUTRITION")}
        rows={nutrition}
        update={updateNutrition}
        addRow={addNutritionRow}
        removeRow={removeNutritionRow}
        onCalculate={calculateNutritionFromIngredients}
        lastCalc={lastCalc}
        stale={lastCalc !== null && lastCalc.signature !== formulaSignature}
      />

      <EquipmentSection
        visible={cfgHas("EQUIPMENT")}
        rows={equipment}
        update={updateEquipmentRow}
        addRow={addEquipmentRow}
        removeRow={removeEquipmentRow}
      />

      <TipsSection
        visible={cfgHas("TIPS")}
        rows={tips}
        update={updateTipRow}
        addRow={addTipRow}
        removeRow={removeTipRow}
      />

      {/* ---- media (T1) ---- */}
      <Surface variant="raised" asChild className="p-4">
        <section>
          <p className="mb-4 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
            MEDIA.SYS
          </p>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="ویدیو / Video URL" hint="youtube / aparat — shown as a retro button on the public page">
              <Input
                type="url"
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=… / https://www.aparat.com/v/…"
                dir="ltr"
              />
            </Field>
          </div>
        </section>
      </Surface>

      {/* ---- story: why it works + safety (T1) ---- */}
      <Surface variant="raised" asChild className="space-y-4 p-4">
        <section>
          <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
            STORY.SYS
          </p>
          <p className="font-mono text-[9px] uppercase tracking-wider text-ink-soft">
            WHY IT WORKS — چرا جواب می‌دهد
          </p>
          <BilingualGroup
            fa="Why it works"
            en="Why it works"
            faNode={
              <Textarea
                value={whyWorksFa}
                onChange={(e) => setWhyWorksFa(e.target.value)}
                dir="rtl"
                rows={3}
              />
            }
            enNode={
              <Textarea
                value={whyWorksEn}
                onChange={(e) => setWhyWorksEn(e.target.value)}
                dir="ltr"
                rows={3}
              />
            }
          />
          <p className="pt-2 font-mono text-[9px] uppercase tracking-wider text-ink-soft">
            SAFETY NOTE — نکته ایمنی (renders in a dashed warning box)
          </p>
          <BilingualGroup
            fa="Safety"
            en="Safety"
            faNode={
              <Textarea
                value={safetyFa}
                onChange={(e) => setSafetyFa(e.target.value)}
                dir="rtl"
                rows={2}
              />
            }
            enNode={
              <Textarea
                value={safetyEn}
                onChange={(e) => setSafetyEn(e.target.value)}
                dir="ltr"
                rows={2}
              />
            }
          />
        </section>
      </Surface>

      {/* ---- care (T1) — fixed 3 bilingual blocks inside careJson ---- */}
      <Surface variant="raised" asChild className="space-y-4 p-4">
        <section hidden={!cfgHas("CARE")}>
          <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
            CARE.SYS
          </p>
          <div className="space-y-4">
            <p className="font-mono text-[9px] uppercase tracking-wider text-ink-soft">
              STORAGE — نگهداری
            </p>
            <BilingualGroup
              fa="Storage"
              en="Storage"
              faNode={
                <Textarea
                  value={care.storage_fa ?? ""}
                  onChange={(e) => setCare((c) => ({ ...c, storage_fa: e.target.value }))}
                  dir="rtl"
                  rows={2}
                />
              }
              enNode={
                <Textarea
                  value={care.storage_en ?? ""}
                  onChange={(e) => setCare((c) => ({ ...c, storage_en: e.target.value }))}
                  dir="ltr"
                  rows={2}
                />
              }
            />
            <p className="pt-2 font-mono text-[9px] uppercase tracking-wider text-ink-soft">
              REHEAT — گرم کردن مجدد
            </p>
            <BilingualGroup
              fa="Reheat"
              en="Reheat"
              faNode={
                <Textarea
                  value={care.reheat_fa ?? ""}
                  onChange={(e) => setCare((c) => ({ ...c, reheat_fa: e.target.value }))}
                  dir="rtl"
                  rows={2}
                />
              }
              enNode={
                <Textarea
                  value={care.reheat_en ?? ""}
                  onChange={(e) => setCare((c) => ({ ...c, reheat_en: e.target.value }))}
                  dir="ltr"
                  rows={2}
                />
              }
            />
            <p className="pt-2 font-mono text-[9px] uppercase tracking-wider text-ink-soft">
              FREEZE — فریز
            </p>
            <BilingualGroup
              fa="Freeze"
              en="Freeze"
              faNode={
                <Textarea
                  value={care.freeze_fa ?? ""}
                  onChange={(e) => setCare((c) => ({ ...c, freeze_fa: e.target.value }))}
                  dir="rtl"
                  rows={2}
                />
              }
              enNode={
                <Textarea
                  value={care.freeze_en ?? ""}
                  onChange={(e) => setCare((c) => ({ ...c, freeze_en: e.target.value }))}
                  dir="ltr"
                  rows={2}
                />
              }
            />
          </div>
        </section>
      </Surface>

      <ScheduleSection
        visible={cfgHas("SCHEDULE")}
        rows={schedule}
        update={updateScheduleRow}
        addRow={addScheduleRow}
        removeRow={removeScheduleRow}
      />

      <FaqSection
        visible={cfgHas("FAQ")}
        rows={faq}
        update={updateFaqRow}
        addRow={addFaqRow}
        removeRow={removeFaqRow}
      />

      <TroubleshootSection
        visible={cfgHas("TROUBLESHOOT")}
        rows={troubleshoot}
        update={updateTroubleshootRow}
        addRow={addTroubleshootRow}
        removeRow={removeTroubleshootRow}
      />

      <TempGuideSection
        visible={cfgHas("TEMP_GUIDE")}
        rows={tempGuide}
        update={updateTempGuideRow}
        addRow={addTempGuideRow}
        removeRow={removeTempGuideRow}
      />

      <SubstitutionsSection
        visible={cfgHas("SUBSTITUTIONS")}
        rows={subs}
        update={updateSubRow}
        addRow={addSubRow}
        removeRow={removeSubRow}
      />

      <BrewParamsSection
        visible={cfgHas("BREW_PARAMS")}
        value={brew}
        onChange={patchBrew}
      />

      <ServeParamsSection
        visible={cfgHas("SERVE_PARAMS")}
        value={serve}
        onChange={patchServe}
      />

      {/* ---- state ---- */}
      <Surface variant="raised" asChild className="p-4">
        <section>
          <p className="mb-4 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
            STATE.SYS
          </p>
          <div className="flex flex-wrap items-center gap-x-10 gap-y-4">
            {/* U — publish moved to the shared EditorShell header */}
            <label className="flex cursor-pointer items-center gap-3">
              <Switch checked={featured} onCheckedChange={setFeatured} />
              <span className="font-mono text-[11px] font-bold uppercase tracking-widest">Featured</span>
            </label>
            <div className="flex min-w-56 items-center gap-3">
              <span className="font-mono text-[11px] font-bold uppercase tracking-widest">سطح دسترسی محتوا</span>
              <Select value={accessLevel} onValueChange={(value: "public" | "club" | "pro") => { setAccessLevel(value); setIsPro(value !== "public"); }}>
                <SelectTrigger dir="rtl"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="public">عمومی</SelectItem>
                  <SelectItem value="club">بایت‌کلاب</SelectItem>
                  <SelectItem value="pro">بایت حرفه‌ای</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <span className="font-mono text-[10px] text-ink-soft">
              slug (fixed): <span dir="ltr">{recipe.slug}</span>
            </span>
          </div>
        </section>
      </Surface>

      {/* ---- author ---- */}
      <Surface variant="raised" asChild className="p-4">
        <section>
          <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
            AUTHOR.SYS · VARIATION-LEVEL
          </p>
          <p className="mt-3 max-w-3xl text-sm leading-7 text-ink-soft" dir="rtl">
            نویسنده روی صفحهٔ خانوادهٔ رسپی نمایش داده نمی‌شود. نویسندهٔ هر متن را جداگانه در ویرایش همان وریشن انتخاب کن؛ {authors.length.toLocaleString("fa-IR")} پروفایل عمومی برای انتخاب موجود است.
          </p>
        </section>
      </Surface>

      {/* ---- tags ---- */}
      <Surface variant="raised" asChild className="p-4">
        <section>
          <p className="mb-3 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
            TAGS.REG ({selectedTags.size} selected)
          </p>
          {tags.length === 0 ? (
            <p className="font-mono text-xs text-ink-soft">no tags in registry</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {tags.map((t) => {
                const on = selectedTags.has(t.slug);
                return (
                  <Button
                    key={t.id}
                    type="button"
                    size="sm"
                    variant={on ? "ink" : "outline"}
                    onClick={() => toggleTag(t.slug)}
                    aria-pressed={on}
                    className="gap-2 font-mono text-[11px] uppercase tracking-wider"
                  >
                    {t.nameEn} / {t.nameFa}
                  </Button>
                );
              })}
            </div>
          )}
        </section>
      </Surface>

      {/* ---- related tools ---- */}
      <Surface variant="raised" asChild className="p-4">
        <section>
          <RelatedToolsChecklist
            value={relatedToolIds}
            onChange={setRelatedToolIds}
            verticalId={verticalId}
          />
        </section>
      </Surface>

      <VariationSection recipe={recipe} />

      {/* ---- SEO ---- */}
      <Surface variant="raised" asChild className="space-y-4 p-4">
        <section>
          <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
            SEO.DAT
          </p>
          <BilingualGroup
            fa="Meta title"
            en="Meta title"
            faNode={
              <>
                <Input value={metaTitleFa} onChange={(e) => setMetaTitleFa(e.target.value)} dir="rtl" />
                <CharMeter value={metaTitleFa} max={CAPS.metaTitle} />
              </>
            }
            enNode={
              <>
                <Input value={metaTitleEn} onChange={(e) => setMetaTitleEn(e.target.value)} dir="ltr" />
                <CharMeter value={metaTitleEn} max={CAPS.metaTitle} />
              </>
            }
          />
          <BilingualGroup
            fa="Meta description"
            en="Meta description"
            faNode={
              <>
                <Textarea
                  value={metaDescriptionFa}
                  onChange={(e) => setMetaDescriptionFa(e.target.value)}
                  dir="rtl"
                  rows={2}
                />
                <CharMeter value={metaDescriptionFa} max={CAPS.metaDescription} />
              </>
            }
            enNode={
              <>
                <Textarea
                  value={metaDescriptionEn}
                  onChange={(e) => setMetaDescriptionEn(e.target.value)}
                  dir="ltr"
                  rows={2}
                />
                <CharMeter value={metaDescriptionEn} max={CAPS.metaDescription} />
              </>
            }
          />
        </section>
      </Surface>

      {/* ---- actions ---- */}
      <Surface variant="raised" className="flex flex-wrap items-center gap-3 p-4">
        <Button
          type="button"
          variant="ink"
          size="sm"
          onClick={onSave}
          disabled={saving}
          className="gap-2 font-mono text-xs uppercase tracking-widest"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Save className="h-4 w-4" aria-hidden />}
          {saving ? "Saving…" : "Save"}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => router.push("/admin/content")}
          className="font-mono text-xs uppercase tracking-widest"
        >
          Cancel
        </Button>
        <span className="ml-auto font-mono text-[10px] uppercase tracking-wider text-ink-soft">
          PUT /api/admin/recipes/{recipe.slug}/edit
        </span>
      </Surface>
    </div>
  );
}
