"use client";

/**
 * /admin/recipes/[id]/edit client (B3 + Delete Variation)
 *
 * PHASE 1.2 — extended recipe fields: META.SYS (servings + featured +
 * difficulty), and three Repeater sections (NUTRITION.SYS / EQUIPMENT.SYS /
 * TIPS.SYS) backed by the nutritionJson / equipmentJson / tipsJson JSON
 * columns. Shared RepeaterRow keeps the three sections DRY; all JSON
 * fields parse defensively on mount (null/empty → empty repeater) and
 * stringify into the PUT body on save.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FlaskConical, Loader2, PencilLine, Plus, Save, Trash2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ImageUpload } from "@/components/admin/image-upload";
import type { AuthorOption } from "@/lib/repositories/users";
import {
  useNutritionCalculator,
  type CalculatorFormulaItem,
  type CalculatorIngredient,
} from "@/hooks/use-nutrition-calculator";

type VariationLite = {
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

/** Defensive parse for the JSON string the server page ships (null/empty/garbage → []). */
function parseRepeater<T>(raw: string | null): T[] {
  if (!raw) return [];
  try {
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v) ? (v as T[]) : [];
  } catch {
    return [];
  }
}

/** T1 — defensive parse for single-object JSON columns (careJson). */
function parseJsonObject<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    const v: unknown = JSON.parse(raw);
    return v && typeof v === "object" && !Array.isArray(v) ? (v as T) : null;
  } catch {
    return null;
  }
}

export type RecipeEditData = {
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
  authorId: string | null;
  verticalId: string;
  category: string | null;
  tagSlugs: string[];
  metaTitleFa: string | null;
  metaTitleEn: string | null;
  metaDescriptionFa: string | null;
  metaDescriptionEn: string | null;
  variations: VariationLite[];
};

function authorLabel(a: AuthorOption): string {
  return `${a.name || a.email.split("@")[0]}${a.title ? ` · ${a.title}` : ""} (@${a.slug})`;
}

type TagOption = { id: string; slug: string; nameFa: string; nameEn: string };

/* D2 — field affordances (caps mirror editSchema in /api/admin/recipes) */
import { CharMeter, RequiredMark, overCap, CHAR_OVERFLOW_HINT } from "@/components/admin/field-affordances";
/* R1/P3 — vertical → builder section matrix (hidden ≠ unmounted) */
import { getBuilderConfig, type BuilderSection } from "@/lib/admin/vertical-builders";

const CAPS = {
  title: 160,
  description: 2000,
  metaTitle: 200,
  metaDescription: 400,
} as const;
type VerticalOption = { id: string; nameFa: string; nameEn: string };
/** registry ingredient — identity fields + PHASE 2 nutrition inputs */
type IngredientOption = CalculatorIngredient & {
  nameFa: string;
  nameEn: string;
  type: string;
  waterFactor: number;
};

function Field({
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

function BilingualGroup({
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
function RepeaterRow({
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
            className="min-h-[24px] border-2 border-brand bg-brand px-2 font-mono text-[10px] font-bold uppercase tracking-widest text-cream shadow-hard-sm hover:bg-brand-deep"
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
function AddRowButton({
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

export function RecipeEditClient({
  recipe,
  authors,
  verticals,
  tags,
  ingredients,
  onDirtyChange,
}: {
  recipe: RecipeEditData;
  authors: AuthorOption[];
  verticals: VerticalOption[];
  tags: TagOption[];
  /** PHASE 2 — registry ingredients (with nutrition per-100g inputs) */
  ingredients: IngredientOption[];
  /** U — reports dirty state to the shared EditorShell save-status badge */
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const router = useRouter();
  const { toast } = useToast();

  /* U — dirty tracking: snapshot-diff of every editable field, reported to
     the shell badge; the clean baseline resets on a successful save. */
  const dirtyCbRef = useRef(onDirtyChange);
  dirtyCbRef.current = onDirtyChange;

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
  // U — publish state lives in the shared EditorShell (publish API owns it);
  // this island no longer reads or writes `published`.
  const [isPro, setIsPro] = useState(recipe.isPro);
  const [verticalId, setVerticalId] = useState(recipe.verticalId);
  const [category, setCategory] = useState(recipe.category ?? "");
  const [selectedTags, setSelectedTags] = useState<Set<string>>(
    new Set(recipe.tagSlugs),
  );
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

  // every formula row across the recipe's variations → calculator input
  const formulaItems = useMemo<CalculatorFormulaItem[]>(
    () => recipe.variations.flatMap((v) => v.formula),
    [recipe.variations],
  );
  const formulaSignature = useMemo(() => JSON.stringify(formulaItems), [formulaItems]);
  const servingsNum = Math.max(1, Number(servings) || 4);
  const { calculate } = useNutritionCalculator({ formulaItems, servings: servingsNum, ingredients });

  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<{ titleFa?: string; titleEn?: string }>({});

  const [newVarFa, setNewVarFa] = useState("");
  const [newVarEn, setNewVarEn] = useState("");
  const [creating, setCreating] = useState(false);

  /* U — dirty snapshot: every editable field EXCEPT publish (shell-owned)
     and transient UI state (saving / new-variation form / calculator). */
  const snapshot = JSON.stringify({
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
    isPro,
    verticalId,
    category,
    tags: [...selectedTags],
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
  });
  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;
  const cleanRef = useRef(snapshot);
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
          authorId: authorId || null,
          verticalId,
          category: category.trim() || null,
          tagSlugs: [...selectedTags],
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
      cleanRef.current = snapshotRef.current;
      dirtyCbRef.current?.(false);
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

  async function onAddVariation() {
    if (creating) return;
    if (newVarFa.trim().length < 1 || newVarEn.trim().length < 1) {
      toast({
        title: "Name required",
        description: "Give the new variation both FA and EN names.",
        variant: "destructive",
      });
      return;
    }
    setCreating(true);
    try {
      const res = await fetch(`/api/admin/recipes/${recipe.id}/variations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nameFa: newVarFa.trim(), nameEn: newVarEn.trim() }),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        slug?: string;
        error?: string;
      };
      if (!res.ok || !payload.slug) {
        throw new Error(payload.error ?? String(res.status));
      }
      toast({ title: "Variation created", description: payload.slug });
      router.push(`/admin/recipes/${encodeURIComponent(recipe.slug)}/${encodeURIComponent(payload.slug)}/edit`);
    } catch (err) {
      toast({
        title: "Create failed",
        description: err instanceof Error ? err.message : "Try again.",
        variant: "destructive",
      });
      setCreating(false);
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

  function updateEquipment(i: number, patch: Partial<EquipmentRow>) {
    setEquipment((rows) => rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  }
  function addEquipmentRow() {
    setEquipment((rows) => [...rows, { name: "", link: null, image: null }]);
  }
  function removeEquipmentRow(i: number) {
    setEquipment((rows) => rows.filter((_, idx) => idx !== i));
  }

  function updateTip(i: number, patch: Partial<TipRow>) {
    setTips((rows) => rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  }
  function addTipRow() {
    setTips((rows) => [...rows, { text_fa: "", text_en: "", is_pro_tip: false }]);
  }
  function removeTipRow(i: number) {
    setTips((rows) => rows.filter((_, idx) => idx !== i));
  }

  /* T1 — FAQ / SCHEDULE repeater row ops (same merge-by-index pattern) */
  function updateFaq(i: number, patch: Partial<FaqRow>) {
    setFaq((rows) => rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  }
  function addFaqRow() {
    setFaq((rows) => [...rows, { q_fa: "", q_en: "", a_fa: "", a_en: "" }]);
  }
  function removeFaqRow(i: number) {
    setFaq((rows) => rows.filter((_, idx) => idx !== i));
  }

  function updateSchedule(i: number, patch: Partial<ScheduleRow>) {
    setSchedule((rows) => rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  }
  function addScheduleRow() {
    setSchedule((rows) => [...rows, { title_fa: "", title_en: "", desc_fa: null, desc_en: null }]);
  }
  function removeScheduleRow(i: number) {
    setSchedule((rows) => rows.filter((_, idx) => idx !== i));
  }

  /* R1/P3 — builder repeater + panel ops (same merge-by-index pattern) */
  function updateTroubleshoot(i: number, patch: Partial<TroubleshootRow>) {
    setTroubleshoot((rows) => rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  }
  function addTroubleshootRow() {
    setTroubleshoot((rows) => [...rows, { problem_fa: "", problem_en: "", cause_fa: "", cause_en: "", fix_fa: "", fix_en: "" }]);
  }
  function removeTroubleshootRow(i: number) {
    setTroubleshoot((rows) => rows.filter((_, idx) => idx !== i));
  }

  function updateTempGuide(i: number, patch: Partial<TempGuideRow>) {
    setTempGuide((rows) => rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  }
  function addTempGuideRow() {
    setTempGuide((rows) => [...rows, { stage_fa: "", stage_en: "", temp: "", note_fa: null, note_en: null }]);
  }
  function removeTempGuideRow(i: number) {
    setTempGuide((rows) => rows.filter((_, idx) => idx !== i));
  }

  function updateSub(i: number, patch: Partial<SubstitutionRow>) {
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
  const calculateNutritionFromIngredients = useCallback(() => {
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
      description: `${formulaItems.length} formula row(s) · ${servingsNum} servings`,
    });
    // preserve manual edits — ask before overwriting filled rows
    if (nutrition.length > 0 && !confirm(`Apply to NUTRITION.SYS? This replaces the current ${nutrition.length} row(s).`)) {
      setLastCalc({ kcal, signature: formulaSignature });
      return;
    }
    setNutrition(rows.map((r) => ({ label: r.label, amount: r.amount, unit: r.unit, dailyValue: r.dailyValue })));
    setLastCalc({ kcal, signature: formulaSignature });
  }, [calculate, formulaItems.length, formulaSignature, nutrition.length, servingsNum, toast]);

  async function handleDeleteVariation(variationSlug: string, variationName: string) {
    if (!confirm(`Are you sure you want to delete "${variationName}"? This cannot be undone.`)) {
      return;
    }

    try {
      const res = await fetch(
        `/api/admin/recipes/${encodeURIComponent(recipe.slug)}/${encodeURIComponent(variationSlug)}/edit`,
        { method: "DELETE" }
      );

      const payload = (await res.json().catch(() => ({}))) as { error?: string };

      if (!res.ok) {
        if (payload.error === "cannot_delete_last_variation") {
          throw new Error("Cannot delete the last variation of a recipe.");
        }
        throw new Error(payload.error ?? String(res.status));
      }

      toast({
        title: "Variation deleted",
        description: `${variationName} removed successfully.`,
      });

      router.refresh();
    } catch (err) {
      toast({
        title: "Delete failed",
        description: err instanceof Error ? err.message : "Unknown error",
        variant: "destructive",
      });
    }
  }

  return (
    <div className="space-y-6">
      {/* ---- basics ---- */}
      <section className="space-y-4 border-2 border-ink bg-surface p-4 shadow-hard">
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
          <Field label="Image">
            <ImageUpload value={image} onChange={setImage} label="Image" />
          </Field>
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
          <Field label="Vertical">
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
      </section>

      {/* ---- times (T1) — cook input lives here now; prep stays in BASICS ---- */}
      <section className="border-2 border-ink bg-surface p-4 shadow-hard">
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
          <p className="mt-3">
            <span className="border-2 border-ink bg-mustard px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-widest text-ink shadow-hard-sm">
              TOTAL = {totalTime} MIN
            </span>
            <span className="ms-2 font-mono text-[9px] uppercase tracking-wider text-ink-soft">
              prep + cook + rest · مجموع زمان‌ها
            </span>
          </p>
        )}
      </section>

      {/* ---- meta (PHASE 1.2) ---- */}
      <section className="border-2 border-ink bg-surface p-4 shadow-hard">
        <p className="mb-4 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          META.SYS
        </p>
        <div className="grid gap-4 md:grid-cols-3">
          <Field label="Servings" hint="yield used by the nutrition math">
            <Input
              type="number"
              min={1}
              max={99}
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
          <label className="flex items-center gap-3 self-end">
            <Switch checked={featured} onCheckedChange={setFeatured} />
            <span className="font-mono text-[11px] font-bold uppercase tracking-widest">
              Featured (spotlight)
            </span>
          </label>
        </div>
      </section>

      {/* ---- nutrition repeater (PHASE 1.2) ---- */}
      <section hidden={!cfgHas("NUTRITION")} className="border-2 border-ink bg-surface p-4 shadow-hard">
        <p className="mb-4 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          NUTRITION.SYS ({nutrition.length})
        </p>
        {nutrition.length === 0 ? (
          <p className="mb-4 font-mono text-xs text-ink-soft">
            no rows yet — add label / amount / unit per nutrient
          </p>
        ) : (
          <div className="mb-4 space-y-3">
            {nutrition.map((row, i) => (
              <RepeaterRow
                key={i}
                label={`ROW ${String(i + 1).padStart(2, "0")}`}
                canRemove={nutrition.length > 1}
                onRemove={() => removeNutritionRow(i)}
              >
                <div className="grid gap-3 md:grid-cols-4">
                  <Field label="Label">
                    <Input
                      value={row.label}
                      onChange={(e) => updateNutrition(i, { label: e.target.value })}
                      dir="ltr"
                    />
                  </Field>
                  <Field label="Amount">
                    <Input
                      value={row.amount}
                      onChange={(e) => updateNutrition(i, { amount: e.target.value })}
                      dir="ltr"
                    />
                  </Field>
                  <Field label="Unit">
                    <Input
                      value={row.unit}
                      onChange={(e) => updateNutrition(i, { unit: e.target.value })}
                      dir="ltr"
                    />
                  </Field>
                  <Field label="Daily value" hint="optional">
                    <Input
                      value={row.dailyValue ?? ""}
                      onChange={(e) => updateNutrition(i, { dailyValue: e.target.value })}
                      dir="ltr"
                    />
                  </Field>
                </div>
              </RepeaterRow>
            ))}
          </div>
        )}
        <div className="flex flex-wrap gap-2 border-t-2 border-dashed border-line pt-3">
          <AddRowButton onClick={addNutritionRow}>Add Row</AddRowButton>
          <Button
            type="button"
            variant="outline"
            onClick={calculateNutritionFromIngredients}
            className="min-h-[32px] border-2 border-ink bg-surface font-mono text-[10px] font-bold uppercase tracking-widest shadow-hard-sm"
          >
            <FlaskConical className="mr-1 h-3.5 w-3.5" aria-hidden />
            Calculate from Ingredients
          </Button>
        </div>
        {/* PHASE 2 — calc status: last result + stale-formula hint */}
        {lastCalc && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="border-2 border-leaf-deep bg-leaf/10 px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-widest text-leaf-deep">
              last calculated: {lastCalc.kcal} kcal/serving
            </span>
            {lastCalc.signature !== formulaSignature && (
              <span className="border-2 border-mustard bg-mustard/20 px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-widest text-crust">
                recalculate?
              </span>
            )}
          </div>
        )}
      </section>

      {/* ---- equipment repeater (PHASE 1.2) ---- */}
      <section hidden={!cfgHas("EQUIPMENT")} className="border-2 border-ink bg-surface p-4 shadow-hard">
        <p className="mb-4 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          EQUIPMENT.SYS ({equipment.length})
        </p>
        {equipment.length === 0 ? (
          <p className="mb-4 font-mono text-xs text-ink-soft">
            no rows yet — name required, link / image optional
          </p>
        ) : (
          <div className="mb-4 space-y-3">
            {equipment.map((row, i) => (
              <RepeaterRow
                key={i}
                label={`ROW ${String(i + 1).padStart(2, "0")}`}
                canRemove={equipment.length > 1}
                onRemove={() => removeEquipmentRow(i)}
              >
                <div className="grid gap-3 md:grid-cols-3">
                  <Field label="Name">
                    <Input
                      value={row.name}
                      onChange={(e) => updateEquipment(i, { name: e.target.value })}
                      dir="ltr"
                    />
                  </Field>
                  <Field label="Link" hint="optional">
                    <Input
                      value={row.link ?? ""}
                      onChange={(e) => updateEquipment(i, { link: e.target.value })}
                      dir="ltr"
                    />
                  </Field>
                  <Field label="Image" hint="optional">
                    <Input
                      value={row.image ?? ""}
                      onChange={(e) => updateEquipment(i, { image: e.target.value })}
                      dir="ltr"
                    />
                  </Field>
                </div>
              </RepeaterRow>
            ))}
          </div>
        )}
        <div className="border-t-2 border-dashed border-line pt-3">
          <AddRowButton onClick={addEquipmentRow}>Add Row</AddRowButton>
        </div>
      </section>

      {/* ---- tips repeater (PHASE 1.2) ---- */}
      <section hidden={!cfgHas("TIPS")} className="border-2 border-ink bg-surface p-4 shadow-hard">
        <p className="mb-4 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          TIPS.SYS ({tips.length})
        </p>
        {tips.length === 0 ? (
          <p className="mb-4 font-mono text-xs text-ink-soft">
            no rows yet — bilingual tip blocks, flag PRO tips
          </p>
        ) : (
          <div className="mb-4 space-y-3">
            {tips.map((row, i) => (
              <RepeaterRow
                key={i}
                label={`ROW ${String(i + 1).padStart(2, "0")}`}
                canRemove={tips.length > 1}
                onRemove={() => removeTipRow(i)}
              >
                <div className="grid gap-3 md:grid-cols-2">
                  <Field label="Text (FA)">
                    <Textarea
                      value={row.text_fa}
                      onChange={(e) => updateTip(i, { text_fa: e.target.value })}
                      dir="rtl"
                      rows={2}
                    />
                  </Field>
                  <Field label="Text (EN)">
                    <Textarea
                      value={row.text_en}
                      onChange={(e) => updateTip(i, { text_en: e.target.value })}
                      dir="ltr"
                      rows={2}
                    />
                  </Field>
                </div>
                <label className="mt-2 flex items-center gap-2">
                  <Checkbox
                    checked={Boolean(row.is_pro_tip)}
                    onCheckedChange={(v) => updateTip(i, { is_pro_tip: v === true })}
                  />
                  <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                    Pro Tip
                  </span>
                </label>
              </RepeaterRow>
            ))}
          </div>
        )}
        <div className="border-t-2 border-dashed border-line pt-3">
          <AddRowButton onClick={addTipRow}>Add Row</AddRowButton>
        </div>
      </section>

      {/* ---- media (T1) ---- */}
      <section className="border-2 border-ink bg-surface p-4 shadow-hard">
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

      {/* ---- story: why it works + safety (T1) ---- */}
      <section className="space-y-4 border-2 border-ink bg-surface p-4 shadow-hard">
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

      {/* ---- care (T1) — fixed 3 bilingual blocks inside careJson ---- */}
      <section hidden={!cfgHas("CARE")} className="space-y-4 border-2 border-ink bg-surface p-4 shadow-hard">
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

      {/* ---- schedule repeater (T1) ---- */}
      <section hidden={!cfgHas("SCHEDULE")} className="border-2 border-ink bg-surface p-4 shadow-hard">
        <p className="mb-4 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          SCHEDULE.SYS ({schedule.length})
        </p>
        {schedule.length === 0 ? (
          <p className="mb-4 font-mono text-xs text-ink-soft">
            no rows yet — ordered timeline (e.g. day 1 mix, day 2 shape &amp; bake)
          </p>
        ) : (
          <div className="mb-4 space-y-3">
            {schedule.map((row, i) => (
              <RepeaterRow
                key={i}
                label={`STEP ${String(i + 1).padStart(2, "0")}`}
                canRemove={schedule.length > 1}
                onRemove={() => removeScheduleRow(i)}
              >
                <div className="grid gap-3 md:grid-cols-2">
                  <Field label="Title (FA)">
                    <Input
                      value={row.title_fa}
                      onChange={(e) => updateSchedule(i, { title_fa: e.target.value })}
                      dir="rtl"
                    />
                  </Field>
                  <Field label="Title (EN)">
                    <Input
                      value={row.title_en}
                      onChange={(e) => updateSchedule(i, { title_en: e.target.value })}
                      dir="ltr"
                    />
                  </Field>
                  <Field label="Description (FA)" hint="optional">
                    <Textarea
                      value={row.desc_fa ?? ""}
                      onChange={(e) => updateSchedule(i, { desc_fa: e.target.value })}
                      dir="rtl"
                      rows={2}
                    />
                  </Field>
                  <Field label="Description (EN)" hint="optional">
                    <Textarea
                      value={row.desc_en ?? ""}
                      onChange={(e) => updateSchedule(i, { desc_en: e.target.value })}
                      dir="ltr"
                      rows={2}
                    />
                  </Field>
                </div>
              </RepeaterRow>
            ))}
          </div>
        )}
        <div className="border-t-2 border-dashed border-line pt-3">
          <AddRowButton onClick={addScheduleRow}>Add Row</AddRowButton>
        </div>
      </section>

      {/* ---- FAQ repeater (T1) ---- */}
      <section hidden={!cfgHas("FAQ")} className="border-2 border-ink bg-surface p-4 shadow-hard">
        <p className="mb-4 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          FAQ.SYS ({faq.length})
        </p>
        {faq.length === 0 ? (
          <p className="mb-4 font-mono text-xs text-ink-soft">
            no rows yet — bilingual Q&amp;A pairs (renders as an accordion + FAQPage JSON-LD)
          </p>
        ) : (
          <div className="mb-4 space-y-3">
            {faq.map((row, i) => (
              <RepeaterRow
                key={i}
                label={`Q${String(i + 1).padStart(2, "0")}`}
                canRemove={faq.length > 1}
                onRemove={() => removeFaqRow(i)}
              >
                <div className="grid gap-3 md:grid-cols-2">
                  <Field label="Question (FA)">
                    <Input
                      value={row.q_fa}
                      onChange={(e) => updateFaq(i, { q_fa: e.target.value })}
                      dir="rtl"
                    />
                  </Field>
                  <Field label="Question (EN)">
                    <Input
                      value={row.q_en}
                      onChange={(e) => updateFaq(i, { q_en: e.target.value })}
                      dir="ltr"
                    />
                  </Field>
                  <Field label="Answer (FA)">
                    <Textarea
                      value={row.a_fa}
                      onChange={(e) => updateFaq(i, { a_fa: e.target.value })}
                      dir="rtl"
                      rows={2}
                    />
                  </Field>
                  <Field label="Answer (EN)">
                    <Textarea
                      value={row.a_en}
                      onChange={(e) => updateFaq(i, { a_en: e.target.value })}
                      dir="ltr"
                      rows={2}
                    />
                  </Field>
                </div>
              </RepeaterRow>
            ))}
          </div>
        )}
        <div className="border-t-2 border-dashed border-line pt-3">
          <AddRowButton onClick={addFaqRow}>Add Row</AddRowButton>
        </div>
      </section>

      {/* ---- R1/P3 — TROUBLESHOOT repeater (vertical-gated) ---- */}
      <section hidden={!cfgHas("TROUBLESHOOT")} className="border-2 border-ink bg-surface p-4 shadow-hard">
        <p className="mb-4 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          TROUBLESHOOT.SYS ({troubleshoot.length})
        </p>
        {troubleshoot.length === 0 ? (
          <p className="mb-4 font-mono text-xs text-ink-soft">
            no rows yet — problem / cause / fix per row (problem required in at least one locale)
          </p>
        ) : (
          <div className="mb-4 space-y-3">
            {troubleshoot.map((row, i) => (
              <RepeaterRow
                key={i}
                label={`TROUBLE ${String(i + 1).padStart(2, "0")}`}
                canRemove={troubleshoot.length > 1}
                onRemove={() => removeTroubleshootRow(i)}
              >
                <div className="grid gap-3 md:grid-cols-2">
                  <Field label="Problem (FA)">
                    <Input value={row.problem_fa} onChange={(e) => updateTroubleshoot(i, { problem_fa: e.target.value })} dir="rtl" />
                  </Field>
                  <Field label="Problem (EN)">
                    <Input value={row.problem_en} onChange={(e) => updateTroubleshoot(i, { problem_en: e.target.value })} dir="ltr" />
                  </Field>
                  <Field label="Cause (FA)">
                    <Textarea value={row.cause_fa} onChange={(e) => updateTroubleshoot(i, { cause_fa: e.target.value })} dir="rtl" rows={2} />
                  </Field>
                  <Field label="Cause (EN)">
                    <Textarea value={row.cause_en} onChange={(e) => updateTroubleshoot(i, { cause_en: e.target.value })} dir="ltr" rows={2} />
                  </Field>
                  <Field label="Fix (FA)">
                    <Textarea value={row.fix_fa} onChange={(e) => updateTroubleshoot(i, { fix_fa: e.target.value })} dir="rtl" rows={2} />
                  </Field>
                  <Field label="Fix (EN)">
                    <Textarea value={row.fix_en} onChange={(e) => updateTroubleshoot(i, { fix_en: e.target.value })} dir="ltr" rows={2} />
                  </Field>
                </div>
              </RepeaterRow>
            ))}
          </div>
        )}
        <div className="border-t-2 border-dashed border-line pt-3">
          <AddRowButton onClick={addTroubleshootRow}>Add Row</AddRowButton>
        </div>
      </section>

      {/* ---- R1/P3 — TEMP GUIDE repeater (vertical-gated) ---- */}
      <section hidden={!cfgHas("TEMP_GUIDE")} className="border-2 border-ink bg-surface p-4 shadow-hard">
        <p className="mb-4 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          TEMP.GUIDE ({tempGuide.length})
        </p>
        {tempGuide.length === 0 ? (
          <p className="mb-4 font-mono text-xs text-ink-soft">
            no rows yet — stage + temp per row (mono chips on the public page)
          </p>
        ) : (
          <div className="mb-4 space-y-3">
            {tempGuide.map((row, i) => (
              <RepeaterRow
                key={i}
                label={`STAGE ${String(i + 1).padStart(2, "0")}`}
                canRemove={tempGuide.length > 1}
                onRemove={() => removeTempGuideRow(i)}
              >
                <div className="grid gap-3 md:grid-cols-2">
                  <Field label="Stage (FA)">
                    <Input value={row.stage_fa} onChange={(e) => updateTempGuide(i, { stage_fa: e.target.value })} dir="rtl" />
                  </Field>
                  <Field label="Stage (EN)">
                    <Input value={row.stage_en} onChange={(e) => updateTempGuide(i, { stage_en: e.target.value })} dir="ltr" />
                  </Field>
                  <Field label="Temp (e.g. 240°C / 460°F)">
                    <Input value={row.temp} onChange={(e) => updateTempGuide(i, { temp: e.target.value })} dir="ltr" />
                  </Field>
                  <Field label="Note (FA)">
                    <Input value={row.note_fa ?? ""} onChange={(e) => updateTempGuide(i, { note_fa: e.target.value })} dir="rtl" />
                  </Field>
                  <Field label="Note (EN)">
                    <Input value={row.note_en ?? ""} onChange={(e) => updateTempGuide(i, { note_en: e.target.value })} dir="ltr" />
                  </Field>
                </div>
              </RepeaterRow>
            ))}
          </div>
        )}
        <div className="border-t-2 border-dashed border-line pt-3">
          <AddRowButton onClick={addTempGuideRow}>Add Row</AddRowButton>
        </div>
      </section>

      {/* ---- R1/P3 — SUBSTITUTIONS repeater (cooking/health) ---- */}
      <section hidden={!cfgHas("SUBSTITUTIONS")} className="border-2 border-ink bg-surface p-4 shadow-hard">
        <p className="mb-4 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          SWAP.SYS ({subs.length})
        </p>
        {subs.length === 0 ? (
          <p className="mb-4 font-mono text-xs text-ink-soft">
            no rows yet — ingredient → substitute (with optional ratio/note)
          </p>
        ) : (
          <div className="mb-4 space-y-3">
            {subs.map((row, i) => (
              <RepeaterRow
                key={i}
                label={`SWAP ${String(i + 1).padStart(2, "0")}`}
                canRemove={subs.length > 1}
                onRemove={() => removeSubRow(i)}
              >
                <div className="grid gap-3 md:grid-cols-2">
                  <Field label="Ingredient (FA)">
                    <Input value={row.ingredient_fa} onChange={(e) => updateSub(i, { ingredient_fa: e.target.value })} dir="rtl" />
                  </Field>
                  <Field label="Ingredient (EN)">
                    <Input value={row.ingredient_en} onChange={(e) => updateSub(i, { ingredient_en: e.target.value })} dir="ltr" />
                  </Field>
                  <Field label="Substitute (FA)">
                    <Input value={row.substitute_fa} onChange={(e) => updateSub(i, { substitute_fa: e.target.value })} dir="rtl" />
                  </Field>
                  <Field label="Substitute (EN)">
                    <Input value={row.substitute_en} onChange={(e) => updateSub(i, { substitute_en: e.target.value })} dir="ltr" />
                  </Field>
                  <Field label="Ratio (FA)">
                    <Input value={row.ratio_fa ?? ""} onChange={(e) => updateSub(i, { ratio_fa: e.target.value })} dir="rtl" />
                  </Field>
                  <Field label="Ratio (EN)">
                    <Input value={row.ratio_en ?? ""} onChange={(e) => updateSub(i, { ratio_en: e.target.value })} dir="ltr" />
                  </Field>
                  <Field label="Note (FA)">
                    <Input value={row.note_fa ?? ""} onChange={(e) => updateSub(i, { note_fa: e.target.value })} dir="rtl" />
                  </Field>
                  <Field label="Note (EN)">
                    <Input value={row.note_en ?? ""} onChange={(e) => updateSub(i, { note_en: e.target.value })} dir="ltr" />
                  </Field>
                </div>
              </RepeaterRow>
            ))}
          </div>
        )}
        <div className="border-t-2 border-dashed border-line pt-3">
          <AddRowButton onClick={addSubRow}>Add Row</AddRowButton>
        </div>
      </section>

      {/* ---- R1/P3 — BREW PARAMS panel (coffee) ---- */}
      <section hidden={!cfgHas("BREW_PARAMS")} className="border-2 border-ink bg-surface p-4 shadow-hard">
        <p className="mb-4 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          BREW.PARAMS
        </p>
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="Temp (°C)">
            <Input
              value={brew.temp_c ?? ""}
              onChange={(e) => patchBrew({ temp_c: e.target.value })}
              dir="ltr"
              inputMode="numeric"
              placeholder="93"
            />
          </Field>
          <Field label="Time (min)">
            <Input
              value={brew.time_min ?? ""}
              onChange={(e) => patchBrew({ time_min: e.target.value })}
              dir="ltr"
              inputMode="numeric"
              placeholder="4"
            />
          </Field>
          <Field label="Grind (FA)">
            <Input value={brew.grind_fa ?? ""} onChange={(e) => patchBrew({ grind_fa: e.target.value })} dir="rtl" />
          </Field>
          <Field label="Grind (EN)">
            <Input value={brew.grind_en ?? ""} onChange={(e) => patchBrew({ grind_en: e.target.value })} dir="ltr" />
          </Field>
          <Field label="Ratio label (e.g. 1:16)">
            <Input value={brew.ratio_label ?? ""} onChange={(e) => patchBrew({ ratio_label: e.target.value })} dir="ltr" />
          </Field>
        </div>
      </section>

      {/* ---- R1/P3 — SERVE PARAMS panel (drinks) ---- */}
      <section hidden={!cfgHas("SERVE_PARAMS")} className="border-2 border-ink bg-surface p-4 shadow-hard">
        <p className="mb-4 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          SERVE.PARAMS
        </p>
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="Glass (FA)">
            <Input value={serve.glass_fa ?? ""} onChange={(e) => patchServe({ glass_fa: e.target.value })} dir="rtl" />
          </Field>
          <Field label="Glass (EN)">
            <Input value={serve.glass_en ?? ""} onChange={(e) => patchServe({ glass_en: e.target.value })} dir="ltr" />
          </Field>
          <Field label="Serve temp">
            <Select value={serve.serve_temp ?? "none"} onValueChange={(v) => patchServe({ serve_temp: v === "none" ? null : v })}>
              <SelectTrigger dir="ltr">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">— none —</SelectItem>
                <SelectItem value="hot">HOT / گرم</SelectItem>
                <SelectItem value="cold">COLD / سرد</SelectItem>
                <SelectItem value="iced">ICED / با یخ</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <label className="flex items-center gap-3 pt-6">
            <Switch checked={serve.ice === true} onCheckedChange={(v) => patchServe({ ice: v })} />
            <span className="font-mono text-[11px] font-bold uppercase tracking-widest">Ice / یخ</span>
          </label>
          <Field label="Note (FA)">
            <Input value={serve.note_fa ?? ""} onChange={(e) => patchServe({ note_fa: e.target.value })} dir="rtl" />
          </Field>
          <Field label="Note (EN)">
            <Input value={serve.note_en ?? ""} onChange={(e) => patchServe({ note_en: e.target.value })} dir="ltr" />
          </Field>
        </div>
      </section>

      {/* ---- state ---- */}
      <section className="border-2 border-ink bg-surface p-4 shadow-hard">
        <p className="mb-4 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          STATE.SYS
        </p>
        <div className="flex flex-wrap items-center gap-x-10 gap-y-4">
          {/* U — publish moved to the shared EditorShell header */}
          <label className="flex items-center gap-3">
            <Switch checked={featured} onCheckedChange={setFeatured} />
            <span className="font-mono text-[11px] font-bold uppercase tracking-widest">Featured</span>
          </label>
          <label className="flex items-center gap-3">
            <Switch checked={isPro} onCheckedChange={setIsPro} />
            <span className="font-mono text-[11px] font-bold uppercase tracking-widest">BYTE CLUB (pro)</span>
          </label>
          <span className="font-mono text-[10px] text-ink-soft">
            slug (fixed): <span dir="ltr">{recipe.slug}</span>
          </span>
        </div>
      </section>

      {/* ---- author ---- */}
      <section className="border-2 border-ink bg-surface p-4 shadow-hard">
        <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          AUTHOR.SYS
        </p>
        <div className="mt-3 grid gap-4 md:grid-cols-2">
          <label className="block space-y-1.5">
            <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
              Author
            </span>
            <Select value={authorId || "none"} onValueChange={(v) => setAuthorId(v === "none" ? "" : v)}>
              <SelectTrigger dir="ltr">
                <SelectValue placeholder="select author" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">— none (unattributed) —</SelectItem>
                {authors.map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {authorLabel(a)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <span className="block font-mono text-[9px] text-ink-soft">
              panel users with a public profile slug (manage in /admin/users)
            </span>
          </label>
        </div>
      </section>

      {/* ---- tags ---- */}
      <section className="border-2 border-ink bg-surface p-4 shadow-hard">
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
                <button
                  key={t.id}
                  type="button"
                  onClick={() => toggleTag(t.slug)}
                  aria-pressed={on}
                  className={cn(
                    "flex min-h-[36px] items-center gap-2 border-2 px-2.5 py-1 font-mono text-[11px] font-bold uppercase tracking-wider transition-colors",
                    on
                      ? "border-ink bg-ink text-cream"
                      : "border-line bg-cream text-ink-soft hover:border-ink hover:text-ink",
                  )}
                >
                  {t.nameEn} / {t.nameFa}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* ---- variations ---- */}
      <section className="border-2 border-ink bg-surface p-4 shadow-hard">
        <p className="mb-3 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          VARIATIONS.SYS ({recipe.variations.length})
        </p>
        {recipe.variations.length === 0 ? (
          <p className="mb-4 font-mono text-xs text-ink-soft">
            no variations yet — add the first one below
          </p>
        ) : (
          <ul className="mb-4 divide-y-2 divide-line border-2 border-line">
            {recipe.variations.map((v) => (
              <li key={v.id} className="flex items-center gap-3 px-3 py-2.5">
                <span className="flex min-w-0 flex-1 flex-col">
                  <span dir="rtl" className="truncate text-sm font-semibold">
                    {v.nameFa}
                  </span>
                  <span dir="ltr" className="truncate font-mono text-[10px] uppercase tracking-wider text-ink-soft">
                    {v.slug} · {v.formulaCount} formula rows
                  </span>
                </span>
                <span
                  className={cn(
                    "shrink-0 border-2 border-ink px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-widest",
                    v.published ? "bg-leaf text-ink" : "bg-mustard text-ink",
                  )}
                >
                  {v.published ? "Published" : "Draft"}
                </span>
                {v.isPro && (
                  <span className="shrink-0 border border-ink px-1 font-mono text-[8px] font-bold uppercase text-brand-deep">
                    PRO
                  </span>
                )}
                <Button
                  asChild
                  variant="outline"
                  className="min-h-[32px] shrink-0 border-2 border-ink bg-cream px-2 font-mono text-[10px] font-bold uppercase tracking-widest shadow-hard-sm"
                >
                  <a href={`/admin/recipes/${encodeURIComponent(recipe.slug)}/${encodeURIComponent(v.slug)}/edit`}>
                    <PencilLine className="mr-1 h-3 w-3" aria-hidden /> Edit
                  </a>
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => handleDeleteVariation(v.slug, v.nameFa)}
                  disabled={recipe.variations.length <= 1}
                  className="min-h-[32px] shrink-0 border-2 border-brand bg-brand font-mono text-[10px] font-bold uppercase tracking-widest text-cream shadow-hard-sm hover:bg-brand-deep disabled:opacity-50 disabled:cursor-not-allowed"
                  title={recipe.variations.length <= 1 ? "Cannot delete the last variation" : "Delete variation"}
                >
                  <Trash2 className="mr-1 h-3 w-3" aria-hidden /> Del
                </Button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap items-end gap-2 border-t-2 border-dashed border-line pt-3">
          <label className="block space-y-1">
            <span className="font-mono text-[9px] font-bold uppercase tracking-widest text-ink-soft">New name (FA)</span>
            <Input value={newVarFa} onChange={(e) => setNewVarFa(e.target.value)} dir="rtl" className="h-9 w-44" />
          </label>
          <label className="block space-y-1">
            <span className="font-mono text-[9px] font-bold uppercase tracking-widest text-ink-soft">New name (EN)</span>
            <Input value={newVarEn} onChange={(e) => setNewVarEn(e.target.value)} dir="ltr" className="h-9 w-44" />
          </label>
          <Button
            type="button"
            onClick={onAddVariation}
            disabled={creating}
            className="min-h-[36px] border-2 border-ink bg-ink font-mono text-[10px] font-bold uppercase tracking-widest text-cream shadow-hard-sm hover:bg-ink-soft"
          >
            {creating ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" aria-hidden /> : <Plus className="mr-1 h-3.5 w-3.5" aria-hidden />}
            Add variation
          </Button>
        </div>
      </section>

      {/* ---- SEO ---- */}
      <section className="space-y-4 border-2 border-ink bg-surface p-4 shadow-hard">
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

      {/* ---- actions ---- */}
      <div className="flex items-center gap-3 border-2 border-ink bg-surface p-4 shadow-hard">
        <Button
          type="button"
          onClick={onSave}
          disabled={saving}
          className="min-h-[40px] border-2 border-ink bg-ink font-mono text-xs font-bold uppercase tracking-widest text-cream shadow-hard-sm hover:bg-ink-soft"
        >
          {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden /> : <Save className="mr-2 h-4 w-4" aria-hidden />}
          {saving ? "Saving…" : "Save"}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => router.push("/admin/content")}
          className="min-h-[40px] border-2 border-ink bg-surface font-mono text-xs font-bold uppercase tracking-widest shadow-hard-sm"
        >
          Cancel
        </Button>
        <span className="ml-auto font-mono text-[10px] uppercase tracking-wider text-ink-soft">
          PUT /api/admin/recipes/{recipe.slug}/edit
        </span>
      </div>
    </div>
  );
}