"use client";

/**
 * /admin/recipes/[recipeSlug]/[variationSlug]/edit client (B3).
 * FORMULA.SYS: ordered rows (ingredient select + baker's % + flour/water
 * flags + remove + up/down reorder) — saved as a FULL replace in one
 * transaction. STEPS.SYS: ordered bilingual blocks (text FA/EN +
 * is_pro_tip + remove + up/down reorder). `locked` is a SERVER-derived
 * marker (gating), not stored data — not editable here.
 * Save → PUT /api/admin/recipes/<recipeSlug>/<variationSlug>/edit.
 */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, ExternalLink, Loader2, Plus, Save, Sparkles, Timer, Trash2 } from "lucide-react";
import type { AdminStepBlock, AdminVariation } from "@/lib/repositories/recipes";
import type { AuthorOption } from "@/lib/repositories/users";
import { defaultGuidedMode, guidedModeHref } from "@/lib/cook/guided-mode";
import { enrichStepsForGuidedMode, inferStepModeStage, MODE_STAGE_OPTIONS } from "@/lib/cook/step-inference";
import { inferCookPixelScene } from "@/lib/cook/pixel-scene";
import { StepPixelScenePicker } from "@/components/admin/step-pixel-scene-picker";
import { useToast } from "@/hooks/use-toast";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Surface } from "@/components/ui/surface";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { RelatedToolsChecklist } from "@/components/admin/related-tools-checklist";

type IngredientOption = {
  id: string;
  nameFa: string;
  nameEn: string;
  type: string;
  waterFactor: number;
};

type FormulaRow = {
  ingredientId: string;
  bakersPct: string;
  isFlour: boolean;
  isWater: boolean;
};

/* D2 — field affordances (caps mirror the variation edit-schema). */
import { CharMeter, RequiredMark, overCap, CHAR_OVERFLOW_HINT } from "@/components/admin/field-affordances";

const CAPS = { name: 120 } as const;

function Field({
  label,
  required = false,
  children,
}: {
  label: string;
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
    </label>
  );
}

export function VariationEditClient({
  recipeSlug,
  verticalId = "cooking",
  variation,
  ingredients,
  authors,
  canAssignAuthor,
  defaultAuthorId,
  relatedRegistries,
}: {
  recipeSlug: string;
  verticalId?: string;
  variation: AdminVariation;
  ingredients: IngredientOption[];
  authors: AuthorOption[];
  canAssignAuthor: boolean;
  defaultAuthorId?: string;
  relatedRegistries: {
    articlesLight: { slug: string; titleFa: string; titleEn: string }[];
    productsLight: { slug: string; nameFa: string; nameEn: string }[];
  };
}) {
  const router = useRouter();
  const { toast } = useToast();

  const [nameFa, setNameFa] = useState(variation.nameFa);
  const [nameEn, setNameEn] = useState(variation.nameEn);
  const [authorId, setAuthorId] = useState(variation.authorId ?? defaultAuthorId ?? "");
  const [difficulty, setDifficulty] = useState(variation.difficulty ?? "inherit");
  const [servings, setServings] = useState(variation.servings == null ? "" : String(variation.servings));
  const [source, setSource] = useState(variation.source);
  const [videoUrl, setVideoUrl] = useState(variation.videoUrl ?? "");
  const [targetPieces, setTargetPieces] = useState(String(variation.targetPieces));
  const [targetWeightPerPieceG, setTargetWeightPerPieceG] = useState(
    String(variation.targetWeightPerPieceG),
  );
  const [fermentType, setFermentType] = useState(variation.fermentType);
  const [fermentHours, setFermentHours] = useState(String(variation.fermentHours));
  const [fermentTempC, setFermentTempC] = useState(String(variation.fermentTempC));
  const [published, setPublished] = useState(variation.published);
  const [isPro, setIsPro] = useState(variation.isPro);
  const [accessLevel, setAccessLevel] = useState<"public" | "club" | "pro">(variation.accessLevel ?? (variation.isPro ? "club" : "public"));
  const [prefermentType, setPrefermentType] = useState(variation.prefermentType ?? "");
  const [prefermentFlourPct, setPrefermentFlourPct] = useState(
    variation.prefermentFlourPct === null ? "" : String(variation.prefermentFlourPct),
  );
  const [prefermentHydrationPct, setPrefermentHydrationPct] = useState(
    variation.prefermentHydrationPct === null ? "" : String(variation.prefermentHydrationPct),
  );
  const [prefermentYeastPct, setPrefermentYeastPct] = useState(
    variation.prefermentYeastPct === null ? "" : String(variation.prefermentYeastPct),
  );
  const [starterHydrationPct, setStarterHydrationPct] = useState(
    variation.starterHydrationPct === null ? "" : String(variation.starterHydrationPct),
  );
  const [proNotesFa, setProNotesFa] = useState(variation.proNotesFa ?? "");
  const [proNotesEn, setProNotesEn] = useState(variation.proNotesEn ?? "");
  const [relatedArticleIds, setRelatedArticleIds] = useState(variation.relatedArticleIds ?? []);
  const [relatedProductIds, setRelatedProductIds] = useState(variation.relatedProductIds ?? []);
  const [relatedToolIds, setRelatedToolIds] = useState(variation.relatedToolIds ?? []);

  const [formula, setFormula] = useState<FormulaRow[]>(
    variation.formula.map((f) => ({
      ingredientId: f.ingredientId,
      bakersPct: String(f.bakersPct),
      isFlour: f.isFlour,
      isWater: f.isWater,
    })),
  );
  const [steps, setSteps] = useState<AdminStepBlock[]>(variation.steps);

  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<{ nameFa?: string; nameEn?: string }>({});

  /* ---- formula rows ---- */
  function addFormulaRow() {
    const used = new Set(formula.map((r) => r.ingredientId));
    const free = ingredients.find((i) => !used.has(i.id)) ?? ingredients[0];
    if (!free) {
      toast({ title: "No ingredients in registry", variant: "destructive" });
      return;
    }
    setFormula((prev) => [
      ...prev,
      { ingredientId: free.id, bakersPct: "0", isFlour: free.type === "flour", isWater: free.type === "water" },
    ]);
  }

  function moveFormulaRow(index: number, dir: -1 | 1) {
    setFormula((prev) => {
      const next = [...prev];
      const j = index + dir;
      if (j < 0 || j >= next.length) return prev;
      [next[index], next[j]] = [next[j], next[index]];
      return next;
    });
  }

  /* ---- steps ---- */
  function addStep() {
    setSteps((prev) => [...prev, { text_fa: "", text_en: "" }]);
  }

  function moveStep(index: number, dir: -1 | 1) {
    setSteps((prev) => {
      const next = [...prev];
      const j = index + dir;
      if (j < 0 || j >= next.length) return prev;
      [next[index], next[j]] = [next[j], next[index]];
      return next;
    });
  }

  function num(value: string): number {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
  }

  function nullableNum(value: string): number | null {
    const t = value.trim();
    if (!t) return null;
    const n = Number(t);
    return Number.isFinite(n) ? n : null;
  }

  function validate(): boolean {
    const e: { nameFa?: string; nameEn?: string } = {};
    if (nameFa.trim().length < 1) e.nameFa = "required";
    if (nameEn.trim().length < 1) e.nameEn = "required";
    setErrors(e);
    const badStep = steps.some((s) => !s.text_fa.trim() || !s.text_en.trim());
    return Object.keys(e).length === 0 && !badStep;
  }

  async function onSave() {
    if (saving) return;
    /* D2 — courtesy char-limit block (server zod stays THE boundary). */
    if (
      overCap([
        { value: nameFa, max: CAPS.name },
        { value: nameEn, max: CAPS.name },
      ])
    ) {
      toast({ title: "Too long", description: CHAR_OVERFLOW_HINT, variant: "destructive" });
      return;
    }
    if (!validate()) {
      toast({
        title: "Validation failed",
        description:
          steps.some((s) => !s.text_fa.trim() || !s.text_en.trim())
            ? "Every step needs both FA and EN text (or remove the empty step)."
            : "Both variation names are required.",
        variant: "destructive",
      });
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(
        `/api/admin/recipes/${encodeURIComponent(recipeSlug)}/${encodeURIComponent(variation.slug)}/edit`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            nameFa: nameFa.trim(),
            nameEn: nameEn.trim(),
            authorId: canAssignAuthor ? (authorId || null) : (defaultAuthorId ?? (authorId || null)),
            difficulty: difficulty === "inherit" ? null : difficulty,
            servings: servings.trim() === "" ? null : Number(servings),
            source,
            videoUrl: videoUrl.trim() || null,
            targetPieces: Math.max(1, Math.round(num(targetPieces))),
            targetWeightPerPieceG: Math.max(1, num(targetWeightPerPieceG)),
            fermentType: fermentType.trim() || "room",
            fermentHours: num(fermentHours),
            fermentTempC: num(fermentTempC),
            published,
            isPro,
            accessLevel,
            prefermentType: prefermentType.trim() || null,
            prefermentFlourPct: nullableNum(prefermentFlourPct),
            prefermentHydrationPct: nullableNum(prefermentHydrationPct),
            prefermentYeastPct: nullableNum(prefermentYeastPct),
            starterHydrationPct: nullableNum(starterHydrationPct),
            proNotesFa: proNotesFa.trim() || null,
            proNotesEn: proNotesEn.trim() || null,
            relatedArticleIds,
            relatedProductIds,
            relatedToolIds,
            steps: steps.map((s) => ({
              text_fa: s.text_fa,
              text_en: s.text_en,
              ...(s.timer_min !== undefined ? { timer_min: s.timer_min } : {}),
              ...(s.mode_stage ? { mode_stage: s.mode_stage } : {}),
              ...(s.pixel_scene ? { pixel_scene: s.pixel_scene } : {}),
              ...(s.duration_seconds !== undefined ? { duration_seconds: s.duration_seconds } : {}),
              ...(s.water_add_g !== undefined ? { water_add_g: s.water_add_g } : {}),
              ...(s.is_pro_tip ? { is_pro_tip: true } : {}),
              ...(s.access_level ? { access_level: s.access_level } : {}),
            })),
            formula: formula.map((r) => ({
              ingredientId: r.ingredientId,
              bakersPct: num(r.bakersPct),
              isFlour: r.isFlour,
              isWater: r.isWater,
            })),
          }),
        },
      );
      const payload = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok || payload.error) {
        throw new Error(payload.error ?? String(res.status));
      }
      toast({
        title: "Saved",
        description: `${variation.slug} updated — public pages revalidated.`,
      });
      router.refresh();
    } catch (err) {
      toast({
        title: "Save failed",
        description:
          err instanceof Error && err.message === "forbidden"
            ? "Your role cannot edit variations."
            : "The variation was NOT saved — try again.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  }

  const guidedHref = guidedModeHref(recipeSlug, variation.slug, defaultGuidedMode(verticalId));
  const publicHref = `/recipes/${encodeURIComponent(recipeSlug)}/${encodeURIComponent(variation.slug)}`;

  return (
    <div className="space-y-6">
      <Surface variant="raised" className="flex flex-wrap items-center gap-2 p-3">
        <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          QUICK PREVIEW
        </span>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="sm">
            <a href={publicHref} target="_blank" rel="noreferrer">
              <ExternalLink className="h-3.5 w-3.5" aria-hidden />
              Public page
            </a>
          </Button>
          <Button asChild variant="outline" size="sm">
            <a href={guidedHref} target="_blank" rel="noreferrer">
              <ExternalLink className="h-3.5 w-3.5" aria-hidden />
              Guided mode ({defaultGuidedMode(verticalId)})
            </a>
          </Button>
        </div>
      </Surface>

      {/* ---- meta ---- */}
      <Surface variant="raised" asChild className="space-y-4 p-4">
      <section>
        <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          BASICS.SYS
        </p>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Name (FA)" required>
            <>
              <Input value={nameFa} onChange={(e) => setNameFa(e.target.value)} dir="rtl" required aria-invalid={Boolean(errors.nameFa)} />
              <CharMeter value={nameFa} max={CAPS.name} />
              {errors.nameFa && <span className="font-mono text-[9px] font-bold text-brand-deep">{errors.nameFa}</span>}
            </>
          </Field>
          <Field label="Name (EN)" required>
            <>
              <Input value={nameEn} onChange={(e) => setNameEn(e.target.value)} dir="ltr" required aria-invalid={Boolean(errors.nameEn)} />
              <CharMeter value={nameEn} max={CAPS.name} />
              {errors.nameEn && <span className="font-mono text-[9px] font-bold text-brand-deep">{errors.nameEn}</span>}
            </>
          </Field>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          <Field label="Difficulty">
            <Select value={difficulty} onValueChange={setDifficulty}>
              <SelectTrigger dir="ltr"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="inherit">Use recipe default</SelectItem>
                <SelectItem value="easy">Easy</SelectItem>
                <SelectItem value="medium">Medium</SelectItem>
                <SelectItem value="advanced">Advanced</SelectItem>
                <SelectItem value="professional">Professional</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="نویسندهٔ این روایت / Author">
            {canAssignAuthor ? (
              <Select value={authorId || "none"} onValueChange={(value) => setAuthorId(value === "none" ? "" : value)}>
                <SelectTrigger dir="rtl"><SelectValue placeholder="بدون نویسنده" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">بدون نویسنده</SelectItem>
                  {authors.map((author) => (
                    <SelectItem key={author.id} value={author.id}>
                      {author.name?.trim() || (author.username ? `@${author.username}` : author.email)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <Surface variant="muted" className="px-3 py-2 text-sm" dir="rtl">این روایت با نام شما ثبت می‌شود.</Surface>
            )}
          </Field>
          <Field label="تعداد سروینگ این روایت / Servings">
            <Input type="number" min={1} max={9999} step={1} value={servings} onChange={(e) => setServings(e.target.value)} dir="ltr" placeholder="Recipe default / پیش‌فرض دستور" data-number-locale="latin" />
            <p className="mt-2 text-xs leading-6 text-ink-soft" dir="rtl">تعداد سهم خوراکی کل دستور؛ مثلاً ۶ چانه برای ۶ سروینگ. خالی: استفاده از پیش‌فرض دستور.</p>
            {Number(servings) > 0 && Number(targetPieces) > 0 && Number(targetWeightPerPieceG) > 0 && variation.measureMode === "bakers" && <p className="mt-1 text-xs leading-6" dir="rtl">هر سروینگ: {(Number(targetPieces) * Number(targetWeightPerPieceG) / Number(servings)).toLocaleString("fa-IR", { maximumFractionDigits: 1 })} گرم از مواد خمیر</p>}
          </Field>
        </div>
        <div className="grid gap-4 md:grid-cols-4">
          <Field label="Source">
            <Input value={source} onChange={(e) => setSource(e.target.value)} dir="ltr" />
          </Field>
          <Field label="Video URL (YouTube / external)">
            <Input
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              dir="ltr"
              placeholder="https://youtube.com/watch?v=..."
            />
          </Field>
          <Field label="Target pieces">
            <Input type="number" min={1} value={targetPieces} onChange={(e) => setTargetPieces(e.target.value)} dir="ltr" data-number-locale="latin" />
          </Field>
          <Field label="Weight / piece (g)">
            <Input type="number" min={1} value={targetWeightPerPieceG} onChange={(e) => setTargetWeightPerPieceG(e.target.value)} dir="ltr" data-number-locale="latin" />
          </Field>
          <Field label="Ferment type">
            <Input value={fermentType} onChange={(e) => setFermentType(e.target.value)} dir="ltr" placeholder="room | cold | …" />
          </Field>
          <Field label="Ferment hours">
            <Input type="number" min={0} step="0.5" value={fermentHours} onChange={(e) => setFermentHours(e.target.value)} dir="ltr" data-number-locale="latin" />
          </Field>
          <Field label="Ferment temp (°C)">
            <Input type="number" step="0.5" value={fermentTempC} onChange={(e) => setFermentTempC(e.target.value)} dir="ltr" data-number-locale="latin" />
          </Field>
        </div>
        <div className="flex flex-wrap items-center gap-x-10 gap-y-4 border-t-2 border-dashed border-line pt-4">
          <label className="flex cursor-pointer items-center gap-3">
            <Switch checked={published} onCheckedChange={setPublished} />
            <span className="font-mono text-[11px] font-bold uppercase tracking-widest">Published</span>
          </label>
          <Field label="سطح دسترسی محتوا">
            <Select value={accessLevel} onValueChange={(value: "public" | "club" | "pro") => { setAccessLevel(value); setIsPro(value !== "public"); }}>
              <SelectTrigger dir="rtl"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="public">عمومی</SelectItem>
                <SelectItem value="club">بایت‌کلاب</SelectItem>
                <SelectItem value="pro">بایت حرفه‌ای</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <span className="font-mono text-[10px] text-ink-soft" data-number-locale="latin">
            variation slug (fixed): <span dir="ltr">{variation.slug}</span>
          </span>
        </div>
      </section>
      </Surface>

      {/* ---- variation-specific recommendations ---- */}
      <Surface variant="raised" asChild className="space-y-4 p-4">
      <section>
        <div>
          <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">RELATED CONTENT</p>
          <p className="mt-1 text-xs leading-6 text-ink-soft" dir="rtl">این ارتباط‌ها اولویت دارند؛ پیوندهای خانواده در صفحه هم به آن‌ها اضافه می‌شوند و موارد تکراری حذف می‌شوند.</p>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <SlugRelationPicker
            label="Related articles"
            selected={relatedArticleIds}
            items={relatedRegistries.articlesLight.map((item) => ({ slug: item.slug, name: `${item.titleFa} — ${item.titleEn}` }))}
            onChange={setRelatedArticleIds}
          />
          <SlugRelationPicker
            label="Related products"
            selected={relatedProductIds}
            items={relatedRegistries.productsLight.map((item) => ({ slug: item.slug, name: `${item.nameFa} — ${item.nameEn}` }))}
            onChange={setRelatedProductIds}
          />
          <div className="lg:col-span-2">
            <RelatedToolsChecklist
              value={relatedToolIds}
              onChange={setRelatedToolIds}
              verticalId={verticalId}
              compact
            />
          </div>
        </div>
      </section>
      </Surface>

      {/* ---- preferment + pro notes ---- */}
      <Surface variant="raised" asChild className="space-y-4 p-4">
      <section>
        <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          PREFERMENT + PRO NOTES
        </p>
        <div className="grid gap-4 md:grid-cols-4">
          <Field label="Preferment type">
            <Input value={prefermentType} onChange={(e) => setPrefermentType(e.target.value)} dir="ltr" placeholder="biga | poolish | levain…" />
          </Field>
          <Field label="Preferment flour %">
            <Input type="number" min={0} max={100} step="0.1" value={prefermentFlourPct} onChange={(e) => setPrefermentFlourPct(e.target.value)} dir="ltr" data-number-locale="latin" />
          </Field>
          <Field label="Preferment hydration %">
            <Input type="number" min={0} max={100} step="0.1" value={prefermentHydrationPct} onChange={(e) => setPrefermentHydrationPct(e.target.value)} dir="ltr" data-number-locale="latin" />
          </Field>
          <Field label="Preferment yeast %">
            <Input type="number" min={0} max={100} step="0.01" value={prefermentYeastPct} onChange={(e) => setPrefermentYeastPct(e.target.value)} dir="ltr" data-number-locale="latin" />
          </Field>
          <Field label="Starter hydration %">
            <Input type="number" min={0} max={100} step="0.1" value={starterHydrationPct} onChange={(e) => setStarterHydrationPct(e.target.value)} dir="ltr" data-number-locale="latin" />
          </Field>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Pro notes (FA)">
            <Textarea value={proNotesFa} onChange={(e) => setProNotesFa(e.target.value)} dir="rtl" rows={4} />
          </Field>
          <Field label="Pro notes (EN)">
            <Textarea value={proNotesEn} onChange={(e) => setProNotesEn(e.target.value)} dir="ltr" rows={4} />
          </Field>
        </div>
      </section>
      </Surface>

      {/* ---- formula ---- */}
      <Surface variant="raised" asChild className="p-4">
      <section>
        <p className="mb-3 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft" data-number-locale="latin">
          FORMULA.SYS ({formula.length} rows · baker's %)
        </p>
        <div className="space-y-2">
          {formula.map((row, i) => (
            <Surface key={i} variant="inset" className="flex flex-wrap items-center gap-2 p-2.5">
              <span className="w-6 shrink-0 text-center font-mono text-[10px] font-bold text-ink-soft" data-number-locale="latin">
                {String(i + 1).padStart(2, "0")}
              </span>
              <div className="min-w-[180px] flex-1">
                <Select
                  value={row.ingredientId}
                  onValueChange={(v) =>
                    setFormula((prev) => prev.map((r, j) => (j === i ? { ...r, ingredientId: v } : r)))
                  }
                >
                  <SelectTrigger dir="ltr">
                    <SelectValue placeholder="ingredient" />
                  </SelectTrigger>
                  <SelectContent>
                    {ingredients.map((ing) => (
                      <SelectItem key={ing.id} value={ing.id}>
                        {ing.nameEn} / {ing.nameFa}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <label className="flex items-center gap-1 font-mono text-[10px] font-bold uppercase text-ink-soft">
                %
                <Input
                  type="number"
                  min={0}
                  max={1000}
                  step="0.1"
                  value={row.bakersPct}
                  onChange={(e) =>
                    setFormula((prev) => prev.map((r, j) => (j === i ? { ...r, bakersPct: e.target.value } : r)))
                  }
                  dir="ltr"
                  data-number-locale="latin"
                  className="h-9 w-24"
                />
              </label>
              <label className="flex cursor-pointer items-center gap-1.5 font-mono text-[10px] font-bold uppercase text-ink-soft">
                <Checkbox
                  checked={row.isFlour}
                  onCheckedChange={(checked) =>
                    setFormula((prev) => prev.map((r, j) => (j === i ? { ...r, isFlour: Boolean(checked) } : r)))
                  }
                />
                Flour
              </label>
              <label className="flex cursor-pointer items-center gap-1.5 font-mono text-[10px] font-bold uppercase text-ink-soft">
                <Checkbox
                  checked={row.isWater}
                  onCheckedChange={(checked) =>
                    setFormula((prev) => prev.map((r, j) => (j === i ? { ...r, isWater: Boolean(checked) } : r)))
                  }
                />
                Water
              </label>
              <div className="ml-auto flex shrink-0 items-center gap-1">
                <Button type="button" size="icon-xs" variant="outline" onClick={() => moveFormulaRow(i, -1)} disabled={i === 0} aria-label="Move up">
                  <ArrowUp className="h-3.5 w-3.5" aria-hidden />
                </Button>
                <Button type="button" size="icon-xs" variant="outline" onClick={() => moveFormulaRow(i, 1)} disabled={i === formula.length - 1} aria-label="Move down">
                  <ArrowDown className="h-3.5 w-3.5" aria-hidden />
                </Button>
                <Button
                  type="button"
                  size="icon-xs"
                  variant="destructive"
                  onClick={() => setFormula((prev) => prev.filter((_, j) => j !== i))}
                  aria-label="Remove row"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden />
                </Button>
              </div>
            </Surface>
          ))}
        </div>
        <Button
          type="button"
          size="sm"
          onClick={addFormulaRow}
          variant="outline"
          className="mt-3"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden /> Add ingredient
        </Button>
      </section>
      </Surface>

      {/* ---- steps ---- */}
      <Surface variant="raised" asChild className="p-4">
      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft" data-number-locale="latin">
            STEPS.SYS ({steps.length} blocks)
          </p>
          <Button
            type="button"
            size="xs"
            variant="outline"
            disabled={steps.length === 0}
            onClick={() => {
              const res = enrichStepsForGuidedMode(steps, verticalId);
              setSteps(res.steps);
              toast({
                title: "Cook Mode metadata filled",
                description: `${res.stagesAdded} stages · ${res.timersAdded} timers added (save to persist).`,
              });
            }}
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden />
            Auto-fill timers &amp; stages
          </Button>
        </div>
        <div className="space-y-3">
          {steps.map((step, i) => (
            <Surface key={i} variant="inset" className="p-3">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <span className="w-6 shrink-0 text-center font-mono text-[10px] font-bold text-ink-soft" data-number-locale="latin">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <label className="flex cursor-pointer items-center gap-2 font-mono text-[10px] font-bold uppercase text-ink-soft">
                  <Switch
                    size="sm"
                    checked={Boolean(step.is_pro_tip)}
                    onCheckedChange={(checked) =>
                      setSteps((prev) => prev.map((s, j) => (j === i ? { ...s, is_pro_tip: checked } : s)))
                    }
                  />
                  <span>PRO tip</span>
                </label>
                <Select value={step.access_level ?? (step.is_pro_tip ? "club" : "public")} onValueChange={(value: "public" | "club" | "pro") => setSteps((prev) => prev.map((s, j) => (j === i ? { ...s, access_level: value, is_pro_tip: value === "club" } : s)))}>
                  <SelectTrigger className="h-8 w-36 text-[10px]" dir="rtl"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="public">عمومی</SelectItem>
                    <SelectItem value="club">بایت‌کلاب</SelectItem>
                    <SelectItem value="pro">بایت حرفه‌ای</SelectItem>
                  </SelectContent>
                </Select>
                <div className="ml-auto flex items-center gap-1">
                  <Button type="button" size="icon-xs" variant="outline" onClick={() => moveStep(i, -1)} disabled={i === 0} aria-label="Move up">
                    <ArrowUp className="h-3.5 w-3.5" aria-hidden />
                  </Button>
                  <Button type="button" size="icon-xs" variant="outline" onClick={() => moveStep(i, 1)} disabled={i === steps.length - 1} aria-label="Move down">
                    <ArrowDown className="h-3.5 w-3.5" aria-hidden />
                  </Button>
                  <Button
                    type="button"
                    size="icon-xs"
                    variant="destructive"
                    onClick={() => setSteps((prev) => prev.filter((_, j) => j !== i))}
                    aria-label="Remove step"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden />
                  </Button>
                </div>
              </div>
              <div className="grid gap-2 md:grid-cols-2">
                <Textarea
                  value={step.text_fa}
                  onChange={(e) =>
                    setSteps((prev) => prev.map((s, j) => (j === i ? { ...s, text_fa: e.target.value } : s)))
                  }
                  dir="rtl"
                  rows={2}
                  placeholder="متن مرحله (FA)"
                  aria-invalid={!step.text_fa.trim()}
                />
                <Textarea
                  value={step.text_en}
                  onChange={(e) =>
                    setSteps((prev) => prev.map((s, j) => (j === i ? { ...s, text_en: e.target.value } : s)))
                  }
                  dir="ltr"
                  rows={2}
                  placeholder="Step text (EN)"
                  aria-invalid={!step.text_en.trim()}
                />
              </div>
              <div className="mt-2.5 grid gap-2 sm:grid-cols-3">
                <div className="flex flex-col gap-1 font-mono text-[10px] font-bold uppercase text-ink-soft">
                  <span>Mode stage</span>
                  <Select
                    value={step.mode_stage ?? "__none__"}
                    onValueChange={(value) =>
                      setSteps((prev) =>
                        prev.map((s, j) =>
                          j === i
                            ? {
                                ...s,
                                mode_stage:
                                  value === "__none__"
                                    ? undefined
                                    : (value as AdminStepBlock["mode_stage"]),
                              }
                            : s,
                        ),
                      )
                    }
                  >
                    <SelectTrigger className="h-8 text-[11px]" dir="ltr">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="font-mono text-xs">
                      <SelectItem value="__none__">No stage</SelectItem>
                      {MODE_STAGE_OPTIONS.map(([value, label]) => (
                        <SelectItem key={value} value={value}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <label className="flex flex-col gap-1 font-mono text-[10px] font-bold uppercase text-ink-soft">
                  <span className="flex items-center gap-1">
                    <Timer className="h-3 w-3" aria-hidden /> Timer (min)
                  </span>
                  <Input
                    type="number"
                    min={0}
                    max={10000}
                    value={step.timer_min ?? ""}
                    onChange={(e) => {
                      const raw = e.target.value.trim();
                      const val = raw === "" ? undefined : Math.max(0, Math.floor(Number(raw)));
                      setSteps((prev) =>
                        prev.map((s, j) => (j === i ? { ...s, timer_min: Number.isFinite(val) ? val : undefined } : s)),
                      );
                    }}
                    dir="ltr"
                    data-number-locale="latin"
                    className="h-8 text-xs"
                  />
                </label>
                <label className="flex flex-col gap-1 font-mono text-[10px] font-bold uppercase text-ink-soft">
                  <span>Seconds (precise)</span>
                  <Input
                    type="number"
                    min={1}
                    max={86400}
                    value={step.duration_seconds ?? ""}
                    onChange={(e) => {
                      const raw = e.target.value.trim();
                      const val = raw === "" ? undefined : Math.floor(Number(raw));
                      setSteps((prev) =>
                        prev.map((s, j) =>
                          j === i ? { ...s, duration_seconds: val && val > 0 ? val : undefined } : s,
                        ),
                      );
                    }}
                    dir="ltr"
                    data-number-locale="latin"
                    className="h-8 text-xs"
                  />
                </label>
              </div>
              <div className="mt-2.5">
                <StepPixelScenePicker
                  value={step.pixel_scene}
                  inferredScene={inferCookPixelScene(
                    step,
                    defaultGuidedMode(verticalId),
                    step.mode_stage ?? inferStepModeStage(step, defaultGuidedMode(verticalId), i, steps.length),
                  )}
                  stepNumber={i + 1}
                  onChange={(pixel_scene) =>
                    setSteps((prev) =>
                      prev.map((s, j) => (j === i ? { ...s, pixel_scene } : s)),
                    )
                  }
                />
              </div>
            </Surface>
          ))}
        </div>
        <Button
          type="button"
          size="sm"
          onClick={addStep}
          variant="outline"
          className="mt-3"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden /> Add step
        </Button>
      </section>
      </Surface>

      {/* ---- actions ---- */}
      <Surface variant="raised" className="flex flex-wrap items-center gap-3 p-4">
        <Button
          type="button"
          variant="ink"
          onClick={onSave}
          disabled={saving}
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Save className="h-4 w-4" aria-hidden />}
          {saving ? "Saving…" : "Save"}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => router.push(`/admin/recipes/${encodeURIComponent(recipeSlug)}/edit`)}
        >
          Cancel
        </Button>
        <span className="ml-auto font-mono text-[10px] uppercase tracking-wider text-ink-soft" data-number-locale="latin">
          PUT /api/admin/recipes/{recipeSlug}/{variation.slug}/edit
        </span>
      </Surface>
    </div>
  );
}

function SlugRelationPicker({
  label,
  items,
  selected,
  onChange,
}: {
  label: string;
  items: { slug: string; name: string }[];
  selected: string[];
  onChange: (slugs: string[]) => void;
}) {
  const [query, setQuery] = useState("");
  const available = items.filter((item) =>
    !selected.includes(item.slug) && `${item.name} ${item.slug}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()),
  );
  return (
    <div className="space-y-1.5">
      <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">{label}</span>
      <div className="flex min-h-8 flex-wrap gap-1.5">
        {selected.map((slug) => (
          <Badge key={slug} variant="neutral" size="sm" className="gap-1">
            <span dir="auto">{items.find((item) => item.slug === slug)?.name ?? slug}</span>
            <button type="button" aria-label={`remove ${label} ${slug}`} onClick={() => onChange(selected.filter((item) => item !== slug))} className="ml-0.5 rounded-sm px-0.5 font-mono text-[10px] text-brand-deep hover:bg-brand/10">✕</button>
          </Badge>
        ))}
        {selected.length === 0 && <span className="font-mono text-[10px] text-ink-soft">none</span>}
      </div>
      <Input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        aria-label={`Search ${label}`}
        placeholder="Search by name or slug…"
        className="h-9 font-mono text-xs"
      />
      <Select value="" onValueChange={(slug) => { if (slug && !selected.includes(slug)) onChange([...selected, slug]); setQuery(""); }}>
        <SelectTrigger className="h-9 w-full font-mono text-xs"><SelectValue placeholder="+ add…" /></SelectTrigger>
        <SelectContent className="max-h-60 font-mono text-xs">
          {available.map((item) => (
            <SelectItem key={item.slug} value={item.slug}>{item.name}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      {query.trim() && available.length === 0 && <p className="font-mono text-[10px] text-ink-soft">No matches.</p>}
      <p className="font-mono text-[10px] leading-5 text-ink-soft">Selection order is preserved.</p>
    </div>
  );
}
