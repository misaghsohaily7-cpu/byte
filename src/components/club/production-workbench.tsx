"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Download, Plus, Printer, Save, Trash2 } from "lucide-react";
import { AccessPaywall } from "@/components/club/access-paywall";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useLanguage } from "@/context/language-context";
import {
  ProductionProjectSchema,
  summarizeProductionScenario,
  type ProductionIngredient,
  type ProductionProjectInput,
  type ProductionScenario,
} from "@/lib/production-project";

type SavedProject = ProductionProjectInput & {
  id: string;
  createdAt: string;
  updatedAt: string;
};

function nextId(prefix: string) {
  return `${prefix}-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`}`;
}

function blankIngredient(): ProductionIngredient {
  return { id: nextId("ingredient"), name: "", grams: 100, pricePerKgToman: null };
}

function blankScenario(index: number, isFa: boolean): ProductionScenario {
  return {
    id: nextId("scenario"),
    name: isFa ? `سناریو ${index}` : `Scenario ${index}`,
    outputCount: 10,
    ingredients: [blankIngredient()],
  };
}

const FA_TOMAN_FORMAT = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 0 });
const EN_TOMAN_FORMAT = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

function priceCell(value: number | null, isFa: boolean) {
  if (value === null) return isFa ? "وارد نشده" : "Not entered";
  return `${(isFa ? FA_TOMAN_FORMAT : EN_TOMAN_FORMAT).format(value)} ${isFa ? "تومان" : "Toman"}`;
}

function safeCsvCell(value: string | number) {
  const text = String(value);
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function ProductionWorkbench({ canEdit, signedIn }: { canEdit: boolean; signedIn: boolean }) {
  const { isFa } = useLanguage();
  const [title, setTitle] = useState("");
  const [scenarios, setScenarios] = useState<ProductionScenario[]>(() => [blankScenario(1, isFa)]);
  const [projects, setProjects] = useState<SavedProject[]>([]);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(signedIn);
  const labels = isFa
    ? { name: "نام پروژه یا دستور", save: "ذخیره پروژه", update: "ذخیره تغییرات", new: "پروژه تازه", compare: "مقایسه سناریوها", addScenario: "افزودن سناریو", scenario: "سناریو", output: "تعداد خروجی", materials: "مواد اولیه", ingredient: "ماده", grams: "مقدار (گرم)", price: "قیمت هر کیلو (تومان)", addIngredient: "افزودن ماده", total: "هزینه مواد این بچ", perUnit: "هزینه هر خروجی", incomplete: "قیمت بعضی مواد وارد نشده", missing: "مواد بدون قیمت", saveTitle: "عنوان پروژه را بنویسید و دست‌کم یک ماده با مقدار و قیمت معتبر وارد کنید.", saved: "پروژه ذخیره شد.", failed: "ذخیره پروژه انجام نشد.", savedProjects: "پروژه‌های ذخیره‌شده", noProjects: "هنوز پروژه‌ای ذخیره نکرده‌اید.", load: "باز کردن", remove: "حذف", csv: "دریافت CSV", pdf: "چاپ / PDF", readOnly: "پروژه‌های ذخیره‌شده پس از پایان عضویت قابل مشاهده‌اند؛ برای ویرایش و خروجی، عضویت حرفه‌ای لازم است.", login: "برای دیدن پروژه‌ها وارد حساب شوید.", signIn: "ورود به حساب", locked: "ابزارهای کارگاه حرفه‌ای", sampleTitle: "هزینه فقط از قیمت‌هایی محاسبه می‌شود که خودتان وارد می‌کنید. قیمت‌های ناقص جدا مشخص می‌شوند.", deleteConfirm: "این پروژه حذف شود؟", cost: "هزینه", removeScenario: "حذف سناریو", removeIngredient: "حذف ماده" }
    : { name: "Project or recipe name", save: "Save project", update: "Save changes", new: "New project", compare: "Scenario comparison", addScenario: "Add scenario", scenario: "Scenario", output: "Output units", materials: "Ingredients", ingredient: "Ingredient", grams: "Amount (g)", price: "Price per kg (Toman)", addIngredient: "Add ingredient", total: "Material cost per batch", perUnit: "Cost per output", incomplete: "Some ingredient prices are missing", missing: "Missing prices", saveTitle: "Name the project and enter at least one ingredient with a valid amount and price.", saved: "Project saved.", failed: "Could not save the project.", savedProjects: "Saved projects", noProjects: "No projects saved yet.", load: "Open", remove: "Delete", csv: "Download CSV", pdf: "Print / PDF", readOnly: "Saved projects remain visible after membership ends. Editing and exports require BYTE Pro.", login: "Sign in to see your projects.", signIn: "Sign in", locked: "BYTE Pro production workshop", sampleTitle: "Costs use only prices you enter. Missing prices are clearly marked.", deleteConfirm: "Delete this project?", cost: "Cost", removeScenario: "Remove scenario", removeIngredient: "Remove ingredient" };

  const fetchProjects = useCallback(async (signal?: AbortSignal) => {
    if (!signedIn) return [] as SavedProject[];
    const response = await fetch("/api/me/production-projects", { cache: "no-store", signal });
    const data = await response.json();
    if (!response.ok || !Array.isArray(data.projects)) throw new Error("projects_load_failed");
    return data.projects as SavedProject[];
  }, [signedIn]);

  const loadProjects = useCallback(async () => {
    try {
      setProjects(await fetchProjects());
    } catch {
      setMessage(labels.failed);
    } finally {
      setLoading(false);
    }
  }, [fetchProjects, labels.failed]);

  const failedLabelRef = useRef(labels.failed);
  useEffect(() => {
    failedLabelRef.current = labels.failed;
  }, [labels.failed]);

  useEffect(() => {
    if (!signedIn) return;
    const controller = new AbortController();
    void fetchProjects(controller.signal).then((rows) => {
      if (!controller.signal.aborted) setProjects(rows);
    }).catch(() => {
      if (!controller.signal.aborted) setMessage(failedLabelRef.current);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => { controller.abort(); };
  }, [signedIn, fetchProjects]);

  const updateScenario = (index: number, update: (scenario: ProductionScenario) => ProductionScenario) => {
    setScenarios((current) => current.map((scenario, i) => i === index ? update(scenario) : scenario));
  };

  const updateIngredient = (scenarioIndex: number, ingredientId: string, update: (ingredient: ProductionIngredient) => ProductionIngredient) => {
    updateScenario(scenarioIndex, (scenario) => ({
      ...scenario,
      ingredients: scenario.ingredients.map((ingredient) => ingredient.id === ingredientId ? update(ingredient) : ingredient),
    }));
  };

  const scenarioResults = useMemo(() => scenarios.map((scenario) => summarizeProductionScenario(scenario)), [scenarios]);

  const saveProject = async () => {
    const normalizedTitle = title.trim();
    const parsed = ProductionProjectSchema.safeParse({ title: normalizedTitle, scenarios });
    if (!parsed.success) {
      setMessage(labels.saveTitle);
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(projectId ? `/api/me/production-projects/${projectId}` : "/api/me/production-projects", {
        method: projectId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const data = await response.json();
      if (!response.ok || !data.project) throw new Error("save failed");
      setProjectId(data.project.id);
      setMessage(labels.saved);
      await loadProjects();
    } catch {
      setMessage(labels.failed);
    } finally {
      setBusy(false);
    }
  };

  const openProject = (project: SavedProject) => {
    const parsed = ProductionProjectSchema.safeParse({ title: project.title, scenarios: project.scenarios });
    if (!parsed.success) return;
    setProjectId(project.id);
    setTitle(parsed.data.title);
    setScenarios(parsed.data.scenarios);
    setMessage("");
  };

  const deleteProject = async (id: string) => {
    if (!canEdit || !window.confirm(labels.deleteConfirm)) return;
    try {
      const response = await fetch(`/api/me/production-projects/${id}`, { method: "DELETE" });
      if (!response.ok) throw new Error("delete failed");
      if (projectId === id) {
        setProjectId(null);
        setTitle("");
        setScenarios([blankScenario(1, isFa)]);
      }
      await loadProjects();
    } catch {
      setMessage(labels.failed);
    }
  };

  const exportCsv = () => {
    if (!canEdit) return;
    const heading = isFa ? ["پروژه", "سناریو", "خروجی", "ماده", "گرم", "قیمت هر کیلو تومان", "هزینه ماده تومان"] : ["Project", "Scenario", "Output", "Ingredient", "Grams", "Price per kg Toman", "Ingredient cost Toman"];
    const rows = scenarios.flatMap((scenario) => scenario.ingredients.map((ingredient) => [
      title, scenario.name, scenario.outputCount, ingredient.name, ingredient.grams,
      ingredient.pricePerKgToman ?? "", ingredient.pricePerKgToman === null ? "" : ingredient.grams / 1000 * ingredient.pricePerKgToman,
    ]));
    const csv = `\uFEFF${[heading, ...rows].map((row) => row.map(safeCsvCell).join(",")).join("\r\n")}`;
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${(title || "byte-production").replace(/[^\p{L}\p{N}-]+/gu, "-")}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const startNew = () => {
    setProjectId(null);
    setTitle("");
    setScenarios([blankScenario(1, isFa)]);
    setMessage("");
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 md:py-12">
      <style jsx global>{`@media print { body * { visibility: hidden !important; } .production-print-area, .production-print-area * { visibility: visible !important; } .production-print-area { position: absolute !important; inset: 0 !important; width: 100% !important; border: 0 !important; box-shadow: none !important; } .production-hide-print { display: none !important; } }`}</style>
      <div className="production-hide-print mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.28em] text-brand-deep">BYTE PRO · WORKSHOP</p>
          <h1 className="mt-2 font-display text-3xl font-bold">{labels.locked}</h1>
          <p className="mt-2 max-w-2xl leading-7 text-ink-soft">{labels.sampleTitle}</p>
        </div>
        {signedIn && canEdit && (
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={exportCsv}><Download className="h-4 w-4" aria-hidden />{labels.csv}</Button>
            <Button type="button" variant="mustard" onClick={() => window.print()}><Printer className="h-4 w-4" aria-hidden />{labels.pdf}</Button>
          </div>
        )}
      </div>

      {!signedIn ? (
        <div className="production-hide-print rounded-base border-2 border-border bg-secondary-background p-6 shadow-shadow">
          <p>{labels.login}</p>
          <Button asChild variant="mustard" className="mt-4">
            <Link href="/login?next=%2Ftools%2Fproduction">{labels.signIn}</Link>
          </Button>
        </div>
      ) : (
        <>
          {!canEdit && <div className="production-hide-print mb-6 rounded-base border-2 border-border bg-surface-dim p-4 leading-7 text-ink-soft">{labels.readOnly}</div>}
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
            <section className="production-print-area min-w-0 rounded-base border-2 border-border bg-secondary-background p-4 shadow-shadow sm:p-6">
              <div className="production-hide-print mb-5 flex flex-wrap items-center justify-between gap-3">
                <label className="min-w-[16rem] flex-1">
                  <span className="mb-1 block text-sm font-bold">{labels.name}</span>
                  <Input disabled={!canEdit} value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} className="bg-cream" />
                </label>
                <div className="flex gap-2">
                  {canEdit && <Button type="button" variant="outline" onClick={startNew}><Plus className="h-4 w-4" aria-hidden />{labels.new}</Button>}
                  {canEdit && <Button type="button" variant="mustard" onClick={() => void saveProject()} disabled={busy}><Save className="h-4 w-4" aria-hidden />{busy ? "…" : projectId ? labels.update : labels.save}</Button>}
                </div>
              </div>
              <h2 className="mb-4 border-b-2 border-line pb-3 font-display text-xl font-bold">{labels.compare} · {title || labels.locked}</h2>
              <div className="grid gap-4 xl:grid-cols-2">
                {scenarios.map((scenario, scenarioIndex) => {
                  const result = scenarioResults[scenarioIndex];
                  return (
                    <article key={scenario.id} className="min-w-0 rounded-base border-2 border-border bg-cream p-3 shadow-hard-sm sm:p-4">
                      <div className="mb-3 flex items-center gap-2">
                        <Input aria-label={labels.scenario} disabled={!canEdit} value={scenario.name} onChange={(event) => updateScenario(scenarioIndex, (current) => ({ ...current, name: event.target.value }))} maxLength={80} className="min-w-0 flex-1 border-0 border-b-2 border-line bg-transparent px-1 font-bold shadow-none focus-visible:ring-0 focus-visible:border-border" />
                        <label className="flex shrink-0 items-center gap-2 text-xs font-bold">{labels.output}<Input type="number" min={1} max={100000} disabled={!canEdit} value={scenario.outputCount} onChange={(event) => updateScenario(scenarioIndex, (current) => ({ ...current, outputCount: Number(event.target.value) }))} className="h-10 w-20 bg-surface px-2 text-center" /></label>
                        {canEdit && scenarios.length > 1 && <Button type="button" size="icon" variant="outline" aria-label={labels.removeScenario} onClick={() => setScenarios((current) => current.filter((_, i) => i !== scenarioIndex))} className="size-10 min-h-10 text-brand-deep"><Trash2 className="h-4 w-4" aria-hidden /></Button>}
                      </div>
                      <Table className="min-w-[34rem] text-sm">
                        <TableHeader>
                          <TableRow>
                            <TableHead className="p-2 text-xs">{labels.ingredient}</TableHead>
                            <TableHead className="p-2 text-xs">{labels.grams}</TableHead>
                            <TableHead className="p-2 text-xs">{labels.price}</TableHead>
                            <TableHead className="p-2 text-xs">{labels.cost}</TableHead>
                            <TableHead className="production-hide-print p-2" />
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {scenario.ingredients.map((ingredient) => (
                            <TableRow key={ingredient.id}>
                              <TableCell className="p-1"><Input disabled={!canEdit} value={ingredient.name} onChange={(event) => updateIngredient(scenarioIndex, ingredient.id, (row) => ({ ...row, name: event.target.value }))} maxLength={120} placeholder={labels.ingredient} className="h-9 min-w-24 border-transparent bg-transparent shadow-none focus-visible:border-border focus-visible:bg-surface" /></TableCell>
                              <TableCell className="p-1"><Input type="number" min={0.1} step="0.1" disabled={!canEdit} value={ingredient.grams || ""} onChange={(event) => updateIngredient(scenarioIndex, ingredient.id, (row) => ({ ...row, grams: Number(event.target.value) }))} dir="ltr" className="h-9 w-24 border-line bg-surface p-2 text-end shadow-none" /></TableCell>
                              <TableCell className="p-1"><Input type="number" min={0} step="1000" disabled={!canEdit} value={ingredient.pricePerKgToman ?? ""} onChange={(event) => updateIngredient(scenarioIndex, ingredient.id, (row) => ({ ...row, pricePerKgToman: event.target.value === "" ? null : Number(event.target.value) }))} placeholder="—" dir="ltr" className="h-9 w-28 border-line bg-surface p-2 text-end shadow-none" /></TableCell>
                              <TableCell className="whitespace-nowrap p-2 text-end font-mono text-xs">{priceCell(ingredient.pricePerKgToman === null ? null : ingredient.grams / 1000 * ingredient.pricePerKgToman, isFa)}</TableCell>
                              <TableCell className="production-hide-print p-1">{canEdit && scenario.ingredients.length > 1 && <Button type="button" size="icon" variant="ghost" aria-label={labels.removeIngredient} onClick={() => updateScenario(scenarioIndex, (current) => ({ ...current, ingredients: current.ingredients.filter((row) => row.id !== ingredient.id) }))} className="size-9 min-h-9 text-brand-deep"><Trash2 className="h-4 w-4" aria-hidden /></Button>}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                      <div className="production-hide-print mt-3 flex flex-wrap items-center justify-between gap-3">
                        {canEdit && <Button type="button" variant="outline" size="sm" onClick={() => updateScenario(scenarioIndex, (current) => ({ ...current, ingredients: [...current.ingredients, blankIngredient()] }))} disabled={scenario.ingredients.length >= 40} className="text-brand-deep"><Plus className="h-4 w-4" aria-hidden />{labels.addIngredient}</Button>}
                        <div className="ms-auto text-end text-sm">
                          <p>{labels.total}: <strong>{priceCell(result.knownCostToman, isFa)}{!result.isComplete && "*"}</strong></p>
                          <p className="mt-1">{labels.perUnit}: <strong>{priceCell(result.costPerOutputToman, isFa)}</strong></p>
                          {!result.isComplete && <p className="mt-1 text-xs text-ink-soft">{labels.incomplete}: {result.missingPrices.join("، ")}</p>}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
              {canEdit && scenarios.length < 3 && <Button type="button" variant="mustard" onClick={() => setScenarios((current) => [...current, blankScenario(current.length + 1, isFa)])} className="production-hide-print mt-4"><Plus className="h-4 w-4" aria-hidden />{labels.addScenario}</Button>}
              {message && <p role="status" className="production-hide-print mt-4 rounded-base border-2 border-border border-s-4 border-s-mustard bg-cream p-3 text-sm">{message}</p>}
              {!canEdit && <div className="production-hide-print mt-6"><AccessPaywall level="pro" isFa={isFa} /></div>}
            </section>

            <aside className="production-hide-print rounded-base border-2 border-border bg-secondary-background p-4 shadow-shadow">
              <div className="flex items-center justify-between gap-2 border-b-2 border-line pb-3"><h2 className="font-bold">{labels.savedProjects}</h2>{loading && <span aria-label="loading">…</span>}</div>
              {!loading && projects.length === 0 && <p className="py-4 text-sm leading-6 text-ink-soft">{labels.noProjects}</p>}
              <ul className="mt-2 space-y-2">{projects.map((project) => (
                <li key={project.id} className="flex items-center gap-2 rounded-base border-2 border-line bg-surface p-1.5">
                  <Button type="button" variant="ghost" onClick={() => openProject(project)} className="h-auto min-h-11 min-w-0 flex-1 flex-col items-start justify-center gap-0.5 rounded-base border-0 px-2 py-1.5 text-start font-body normal-case tracking-normal shadow-none">
                    <span className="block w-full truncate font-bold">{project.title}</span>
                    <span className="block text-xs text-ink-soft">{new Date(project.updatedAt).toLocaleDateString(isFa ? "fa-IR" : "en-GB")}</span>
                  </Button>
                  {canEdit && <Button type="button" size="icon" variant="outline" onClick={() => void deleteProject(project.id)} aria-label={labels.remove} className="size-9 min-h-9 text-brand-deep"><Trash2 className="h-4 w-4" aria-hidden /></Button>}
                </li>
              ))}</ul>
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
