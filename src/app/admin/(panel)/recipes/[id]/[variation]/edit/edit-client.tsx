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
import { ArrowDown, ArrowUp, Loader2, Plus, Save, Trash2 } from "lucide-react";
import type { AdminStepBlock, AdminVariation } from "@/lib/repositories/recipes";
import type { AuthorOption } from "@/lib/repositories/users";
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
import { CALCULATORS } from "@/lib/tools/calculator-registry";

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
  variation,
  ingredients,
  authors,
  canAssignAuthor,
  defaultAuthorId,
  relatedRegistries,
}: {
  recipeSlug: string;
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

  return (
    <div className="space-y-6">
      {/* ---- meta ---- */}
      <section className="space-y-4 surface-raised p-4">
        <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          BASICS.SYS
        </p>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Name (FA)" required>
            <>
              <Input value={nameFa} onChange={(e) => setNameFa(e.target.value)} dir="rtl" required aria-invalid={Boolean(errors.nameFa)} />
              <CharMeter value={nameFa} max={CAPS.name} />
              {errors.nameFa && <span className="font-mono text-[9px] font-bold text-brand">{errors.nameFa}</span>}
            </>
          </Field>
          <Field label="Name (EN)" required>
            <>
              <Input value={nameEn} onChange={(e) => setNameEn(e.target.value)} dir="ltr" required aria-invalid={Boolean(errors.nameEn)} />
              <CharMeter value={nameEn} max={CAPS.name} />
              {errors.nameEn && <span className="font-mono text-[9px] font-bold text-brand">{errors.nameEn}</span>}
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
              <p className="border-2 border-line bg-surface-dim px-3 py-2 text-sm" dir="rtl">این روایت با نام شما ثبت می‌شود.</p>
            )}
          </Field>
          <Field label="تعداد سروینگ این روایت / Servings">
            <Input type="number" min={1} max={9999} step={1} value={servings} onChange={(e) => setServings(e.target.value)} dir="ltr" placeholder="Recipe default / پیش‌فرض دستور" />
            <p className="mt-2 text-xs leading-6 text-ink-soft" dir="rtl">تعداد سهم خوراکی کل دستور؛ مثلاً ۶ چانه برای ۶ سروینگ. خالی: استفاده از پیش‌فرض دستور.</p>
            {Number(servings) > 0 && Number(targetPieces) > 0 && Number(targetWeightPerPieceG) > 0 && variation.measureMode === "bakers" && <p className="mt-1 text-xs leading-6" dir="rtl">هر سروینگ: {(Number(targetPieces) * Number(targetWeightPerPieceG) / Number(servings)).toLocaleString("fa-IR", { maximumFractionDigits: 1 })} گرم از مواد خمیر</p>}
          </Field>
        </div>
        <div className="grid gap-4 md:grid-cols-4">
          <Field label="Source">
            <Input value={source} onChange={(e) => setSource(e.target.value)} dir="ltr" />
          </Field>
          <Field label="Target pieces">
            <Input type="number" min={1} value={targetPieces} onChange={(e) => setTargetPieces(e.target.value)} dir="ltr" />
          </Field>
          <Field label="Weight / piece (g)">
            <Input type="number" min={1} value={targetWeightPerPieceG} onChange={(e) => setTargetWeightPerPieceG(e.target.value)} dir="ltr" />
          </Field>
          <Field label="Ferment type">
            <Input value={fermentType} onChange={(e) => setFermentType(e.target.value)} dir="ltr" placeholder="room | cold | …" />
          </Field>
          <Field label="Ferment hours">
            <Input type="number" min={0} step="0.5" value={fermentHours} onChange={(e) => setFermentHours(e.target.value)} dir="ltr" />
          </Field>
          <Field label="Ferment temp (°C)">
            <Input type="number" step="0.5" value={fermentTempC} onChange={(e) => setFermentTempC(e.target.value)} dir="ltr" />
          </Field>
        </div>
        <div className="flex flex-wrap items-center gap-x-10 gap-y-4 border-t-2 border-dashed border-line pt-4">
          <label className="flex items-center gap-3">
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
          <span className="font-mono text-[10px] text-ink-soft">
            variation slug (fixed): <span dir="ltr">{variation.slug}</span>
          </span>
        </div>
      </section>

      {/* ---- variation-specific recommendations ---- */}
      <section className="space-y-4 surface-raised p-4">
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
          <SlugRelationPicker
            label="Related active tools"
            selected={relatedToolIds}
            items={CALCULATORS.filter((tool) => tool.status === "live").map((tool) => ({ slug: tool.slug, name: `${tool.nameFa} — ${tool.nameEn}` }))}
            onChange={setRelatedToolIds}
          />
        </div>
      </section>

      {/* ---- preferment + pro notes ---- */}
      <section className="space-y-4 surface-raised p-4">
        <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          PREFERMENT + PRO NOTES
        </p>
        <div className="grid gap-4 md:grid-cols-4">
          <Field label="Preferment type">
            <Input value={prefermentType} onChange={(e) => setPrefermentType(e.target.value)} dir="ltr" placeholder="biga | poolish | levain…" />
          </Field>
          <Field label="Preferment flour %">
            <Input type="number" min={0} max={100} step="0.1" value={prefermentFlourPct} onChange={(e) => setPrefermentFlourPct(e.target.value)} dir="ltr" />
          </Field>
          <Field label="Preferment hydration %">
            <Input type="number" min={0} max={100} step="0.1" value={prefermentHydrationPct} onChange={(e) => setPrefermentHydrationPct(e.target.value)} dir="ltr" />
          </Field>
          <Field label="Preferment yeast %">
            <Input type="number" min={0} max={100} step="0.01" value={prefermentYeastPct} onChange={(e) => setPrefermentYeastPct(e.target.value)} dir="ltr" />
          </Field>
          <Field label="Starter hydration %">
            <Input type="number" min={0} max={100} step="0.1" value={starterHydrationPct} onChange={(e) => setStarterHydrationPct(e.target.value)} dir="ltr" />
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

      {/* ---- formula ---- */}
      <section className="surface-raised p-4">
        <p className="mb-3 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          FORMULA.SYS ({formula.length} rows · baker's %)
        </p>
        <div className="space-y-2">
          {formula.map((row, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2 border-2 border-line bg-cream p-2">
              <span className="w-6 shrink-0 text-center font-mono text-[10px] font-bold text-ink-soft">
                {String(i + 1).padStart(2, "0")}
              </span>
              <div className="min-w-[180px] flex-1">
                <Select
                  value={row.ingredientId}
                  onValueChange={(v) =>
                    setFormula((prev) => prev.map((r, j) => (j === i ? { ...r, ingredientId: v } : r)))
                  }
                >
                  <SelectTrigger dir="ltr" className="h-9 border-2 border-ink bg-surface">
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
                  className="h-9 w-24"
                />
              </label>
              <label className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase text-ink-soft">
                <input
                  type="checkbox"
                  checked={row.isFlour}
                  onChange={(e) =>
                    setFormula((prev) => prev.map((r, j) => (j === i ? { ...r, isFlour: e.target.checked } : r)))
                  }
                  className="h-4 w-4 accent-[var(--color-brand)]"
                />
                Flour
              </label>
              <label className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase text-ink-soft">
                <input
                  type="checkbox"
                  checked={row.isWater}
                  onChange={(e) =>
                    setFormula((prev) => prev.map((r, j) => (j === i ? { ...r, isWater: e.target.checked } : r)))
                  }
                  className="h-4 w-4 accent-[var(--color-brand)]"
                />
                Water
              </label>
              <div className="ml-auto flex shrink-0 items-center gap-1">
                <button type="button" onClick={() => moveFormulaRow(i, -1)} disabled={i === 0} aria-label="Move up"
                  className="border border-line p-1.5 text-ink-soft hover:border-ink hover:text-ink disabled:opacity-30">
                  <ArrowUp className="h-3.5 w-3.5" aria-hidden />
                </button>
                <button type="button" onClick={() => moveFormulaRow(i, 1)} disabled={i === formula.length - 1} aria-label="Move down"
                  className="border border-line p-1.5 text-ink-soft hover:border-ink hover:text-ink disabled:opacity-30">
                  <ArrowDown className="h-3.5 w-3.5" aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={() => setFormula((prev) => prev.filter((_, j) => j !== i))}
                  aria-label="Remove row"
                  className="border border-line p-1.5 text-brand hover:border-brand"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden />
                </button>
              </div>
            </div>
          ))}
        </div>
        <Button
          type="button"
          onClick={addFormulaRow}
          variant="outline"
          className="mt-3 min-h-[36px] border-2 border-ink bg-cream font-mono text-[10px] font-bold uppercase tracking-widest shadow-hard-sm"
        >
          <Plus className="mr-1 h-3.5 w-3.5" aria-hidden /> Add ingredient
        </Button>
      </section>

      {/* ---- steps ---- */}
      <section className="surface-raised p-4">
        <p className="mb-3 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          STEPS.SYS ({steps.length} blocks)
        </p>
        <div className="space-y-3">
          {steps.map((step, i) => (
            <div key={i} className="border-2 border-line bg-cream p-3">
              <div className="mb-2 flex items-center gap-2">
                <span className="w-6 shrink-0 text-center font-mono text-[10px] font-bold text-ink-soft">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <label className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase text-ink-soft">
                  <input
                    type="checkbox"
                    checked={Boolean(step.is_pro_tip)}
                    onChange={(e) =>
                      setSteps((prev) => prev.map((s, j) => (j === i ? { ...s, is_pro_tip: e.target.checked } : s)))
                    }
                    className="h-4 w-4 accent-[var(--color-brand)]"
                  />
                  PRO tip
                </label>
                <Select value={step.access_level ?? (step.is_pro_tip ? "club" : "public")} onValueChange={(value: "public" | "club" | "pro") => setSteps((prev) => prev.map((s, j) => (j === i ? { ...s, access_level: value, is_pro_tip: value === "club" } : s)))}>
                  <SelectTrigger className="h-8 w-36 border border-line bg-surface text-[10px]" dir="rtl"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="public">عمومی</SelectItem>
                    <SelectItem value="club">بایت‌کلاب</SelectItem>
                    <SelectItem value="pro">بایت حرفه‌ای</SelectItem>
                  </SelectContent>
                </Select>
                <div className="ml-auto flex items-center gap-1">
                  <button type="button" onClick={() => moveStep(i, -1)} disabled={i === 0} aria-label="Move up"
                    className="border border-line p-1.5 text-ink-soft hover:border-ink hover:text-ink disabled:opacity-30">
                    <ArrowUp className="h-3.5 w-3.5" aria-hidden />
                  </button>
                  <button type="button" onClick={() => moveStep(i, 1)} disabled={i === steps.length - 1} aria-label="Move down"
                    className="border border-line p-1.5 text-ink-soft hover:border-ink hover:text-ink disabled:opacity-30">
                    <ArrowDown className="h-3.5 w-3.5" aria-hidden />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSteps((prev) => prev.filter((_, j) => j !== i))}
                    aria-label="Remove step"
                    className="border border-line p-1.5 text-brand hover:border-brand"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden />
                  </button>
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
            </div>
          ))}
        </div>
        <Button
          type="button"
          onClick={addStep}
          variant="outline"
          className="mt-3 min-h-[36px] border-2 border-ink bg-cream font-mono text-[10px] font-bold uppercase tracking-widest shadow-hard-sm"
        >
          <Plus className="mr-1 h-3.5 w-3.5" aria-hidden /> Add step
        </Button>
      </section>

      {/* ---- actions ---- */}
      <div className="flex items-center gap-3 surface-raised p-4">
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
          onClick={() => router.push(`/admin/recipes/${encodeURIComponent(recipeSlug)}/edit`)}
          className="min-h-[40px] surface-raised-sm font-mono text-xs font-bold uppercase tracking-widest"
        >
          Cancel
        </Button>
        <span className="ml-auto font-mono text-[10px] uppercase tracking-wider text-ink-soft">
          PUT /api/admin/recipes/{recipeSlug}/{variation.slug}/edit
        </span>
      </div>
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
          <span key={slug} className="flex items-center gap-1 border-2 border-ink bg-cream px-2 py-0.5 text-xs">
            <span dir="auto">{items.find((item) => item.slug === slug)?.name ?? slug}</span>
            <button type="button" aria-label={`remove ${label} ${slug}`} onClick={() => onChange(selected.filter((item) => item !== slug))} className="font-mono text-[10px] text-brand-deep hover:text-brand">✕</button>
          </span>
        ))}
        {selected.length === 0 && <span className="font-mono text-[10px] text-ink-soft">none</span>}
      </div>
      <Input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        aria-label={`Search ${label}`}
        placeholder="Search by name or slug…"
        className="h-9 border-2 border-ink bg-cream font-mono text-xs"
      />
      <Select value="" onValueChange={(slug) => { if (slug && !selected.includes(slug)) onChange([...selected, slug]); setQuery(""); }}>
        <SelectTrigger className="h-9 w-full border-2 border-ink bg-cream font-mono text-xs"><SelectValue placeholder="+ add…" /></SelectTrigger>
        <SelectContent className="max-h-60 border-2 border-ink font-mono text-xs">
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
