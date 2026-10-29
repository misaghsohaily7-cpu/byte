"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Download, Plus, Printer, Save, Trash2 } from "lucide-react";
import { AccessPaywall } from "@/components/club/access-paywall";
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

function priceCell(value: number | null, isFa: boolean) {
  if (value === null) return isFa ? "وارد نشده" : "Not entered";
  return `${new Intl.NumberFormat(isFa ? "fa-IR" : "en-US", { maximumFractionDigits: 0 }).format(value)} ${isFa ? "تومان" : "Toman"}`;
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

  const fetchProjects = useCallback(async () => {
    if (!signedIn) return [] as SavedProject[];
    const response = await fetch("/api/me/production-projects", { cache: "no-store" });
    const data = await response.json();
    if (!response.ok || !Array.isArray(data.projects)) throw new Error(labels.failed);
    return data.projects as SavedProject[];
  }, [signedIn, labels.failed]);

  const loadProjects = useCallback(async () => {
    try {
      setProjects(await fetchProjects());
    } catch {
      setMessage(labels.failed);
    } finally {
      setLoading(false);
    }
  }, [fetchProjects, labels.failed]);

  useEffect(() => {
    if (!signedIn) return;
    let alive = true;
    void fetchProjects().then((rows) => {
      if (alive) setProjects(rows);
    }).catch(() => {
      if (alive) setMessage(labels.failed);
    }).finally(() => {
      if (alive) setLoading(false);
    });
    return () => { alive = false; };
  }, [signedIn, fetchProjects, labels.failed]);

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
            <button type="button" onClick={exportCsv} className="inline-flex items-center gap-2 border-2 border-ink bg-surface px-4 py-3 font-bold shadow-hard-sm hover:bg-surface-dim"><Download className="h-4 w-4" />{labels.csv}</button>
            <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 border-2 border-ink bg-mustard px-4 py-3 font-bold text-ink-on-accent shadow-hard-sm hover:brightness-95"><Printer className="h-4 w-4" />{labels.pdf}</button>
          </div>
        )}
      </div>

      {!signedIn ? (
        <div className="production-hide-print border-2 border-ink bg-surface p-6 shadow-hard-sm">
          <p>{labels.login}</p><Link className="mt-4 inline-flex border-2 border-ink bg-mustard px-4 py-2 font-bold" href="/login?next=%2Ftools%2Fproduction">{labels.signIn}</Link>
        </div>
      ) : (
        <>
          {!canEdit && <div className="production-hide-print mb-6 border-2 border-ink bg-surface-dim p-4 leading-7 text-ink-soft">{labels.readOnly}</div>}
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
            <section className="production-print-area min-w-0 border-2 border-ink bg-surface p-4 shadow-hard sm:p-6">
              <div className="production-hide-print mb-5 flex flex-wrap items-center justify-between gap-3">
                <label className="min-w-[16rem] flex-1">
                  <span className="mb-1 block text-sm font-bold">{labels.name}</span>
                  <input disabled={!canEdit} value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} className="w-full border-2 border-ink bg-cream px-3 py-2 outline-none focus:ring-2 focus:ring-mustard disabled:opacity-60" />
                </label>
                <div className="flex gap-2">
                  {canEdit && <button type="button" onClick={startNew} className="inline-flex items-center gap-2 border-2 border-ink bg-cream px-3 py-2 font-bold shadow-hard-sm"><Plus className="h-4 w-4" />{labels.new}</button>}
                  {canEdit && <button type="button" onClick={() => void saveProject()} disabled={busy} className="inline-flex items-center gap-2 border-2 border-ink bg-mustard px-3 py-2 font-bold shadow-hard-sm disabled:opacity-50"><Save className="h-4 w-4" />{busy ? "…" : projectId ? labels.update : labels.save}</button>}
                </div>
              </div>
              <h2 className="mb-4 border-b-2 border-line pb-3 font-display text-xl font-bold">{labels.compare} · {title || labels.locked}</h2>
              <div className="grid gap-4 xl:grid-cols-2">
                {scenarios.map((scenario, scenarioIndex) => {
                  const result = scenarioResults[scenarioIndex];
                  return (
                    <article key={scenario.id} className="min-w-0 border-2 border-ink bg-cream p-3 shadow-hard-sm sm:p-4">
                      <div className="mb-3 flex items-center gap-2">
                        <input aria-label={labels.scenario} disabled={!canEdit} value={scenario.name} onChange={(event) => updateScenario(scenarioIndex, (current) => ({ ...current, name: event.target.value }))} maxLength={80} className="min-w-0 flex-1 border-b-2 border-line bg-transparent px-1 py-2 font-bold outline-none focus:border-ink disabled:opacity-60" />
                        <label className="flex shrink-0 items-center gap-2 text-xs font-bold">{labels.output}<input type="number" min={1} max={100000} disabled={!canEdit} value={scenario.outputCount} onChange={(event) => updateScenario(scenarioIndex, (current) => ({ ...current, outputCount: Number(event.target.value) }))} className="w-20 border-2 border-ink bg-surface px-2 py-2 text-center" /></label>
                        {canEdit && scenarios.length > 1 && <button type="button" aria-label={labels.removeScenario} onClick={() => setScenarios((current) => current.filter((_, i) => i !== scenarioIndex))} className="border-2 border-ink p-2 text-brand-deep"><Trash2 className="h-4 w-4" /></button>}
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[34rem] border-collapse text-sm">
                          <thead><tr className="border-b border-line text-right text-xs text-ink-soft"><th className="p-2">{labels.ingredient}</th><th className="p-2">{labels.grams}</th><th className="p-2">{labels.price}</th><th className="p-2">{labels.cost}</th><th className="production-hide-print p-2" /></tr></thead>
                          <tbody>{scenario.ingredients.map((ingredient) => (
                            <tr key={ingredient.id} className="border-b border-line/70">
                              <td className="p-1"><input disabled={!canEdit} value={ingredient.name} onChange={(event) => updateIngredient(scenarioIndex, ingredient.id, (row) => ({ ...row, name: event.target.value }))} maxLength={120} placeholder={labels.ingredient} className="w-full min-w-24 bg-transparent p-2 outline-none focus:bg-surface disabled:opacity-70" /></td>
                              <td className="p-1"><input type="number" min={0.1} step="0.1" disabled={!canEdit} value={ingredient.grams || ""} onChange={(event) => updateIngredient(scenarioIndex, ingredient.id, (row) => ({ ...row, grams: Number(event.target.value) }))} className="w-24 border border-line bg-surface p-2 text-left" /></td>
                              <td className="p-1"><input type="number" min={0} step="1000" disabled={!canEdit} value={ingredient.pricePerKgToman ?? ""} onChange={(event) => updateIngredient(scenarioIndex, ingredient.id, (row) => ({ ...row, pricePerKgToman: event.target.value === "" ? null : Number(event.target.value) }))} placeholder="—" className="w-28 border border-line bg-surface p-2 text-left" /></td>
                              <td className="whitespace-nowrap p-2 text-left font-mono text-xs">{priceCell(ingredient.pricePerKgToman === null ? null : ingredient.grams / 1000 * ingredient.pricePerKgToman, isFa)}</td>
                              <td className="production-hide-print p-1">{canEdit && scenario.ingredients.length > 1 && <button type="button" aria-label={labels.removeIngredient} onClick={() => updateScenario(scenarioIndex, (current) => ({ ...current, ingredients: current.ingredients.filter((row) => row.id !== ingredient.id) }))} className="p-2 text-brand-deep"><Trash2 className="h-4 w-4" /></button>}</td>
                            </tr>
                          ))}</tbody>
                        </table>
                      </div>
                      <div className="production-hide-print mt-3 flex flex-wrap items-center justify-between gap-3">
                        {canEdit && <button type="button" onClick={() => updateScenario(scenarioIndex, (current) => ({ ...current, ingredients: [...current.ingredients, blankIngredient()] }))} disabled={scenario.ingredients.length >= 40} className="inline-flex items-center gap-1 text-sm font-bold text-brand-deep disabled:opacity-40"><Plus className="h-4 w-4" />{labels.addIngredient}</button>}
                        <div className="ms-auto text-left text-sm">
                          <p>{labels.total}: <strong>{priceCell(result.knownCostToman, isFa)}{!result.isComplete && "*"}</strong></p>
                          <p className="mt-1">{labels.perUnit}: <strong>{priceCell(result.costPerOutputToman, isFa)}</strong></p>
                          {!result.isComplete && <p className="mt-1 text-xs text-ink-soft">{labels.incomplete}: {result.missingPrices.join("، ")}</p>}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
              {canEdit && scenarios.length < 3 && <button type="button" onClick={() => setScenarios((current) => [...current, blankScenario(current.length + 1, isFa)])} className="production-hide-print mt-4 inline-flex items-center gap-2 border-2 border-ink bg-mustard px-4 py-2 font-bold shadow-hard-sm"><Plus className="h-4 w-4" />{labels.addScenario}</button>}
              {message && <p role="status" className="production-hide-print mt-4 border-r-4 border-mustard bg-cream p-3 text-sm">{message}</p>}
              {!canEdit && <div className="production-hide-print mt-6"><AccessPaywall level="pro" isFa={isFa} /></div>}
            </section>

            <aside className="production-hide-print border-2 border-ink bg-surface p-4 shadow-hard-sm">
              <div className="flex items-center justify-between gap-2 border-b-2 border-line pb-3"><h2 className="font-bold">{labels.savedProjects}</h2>{loading && <span aria-label="loading">…</span>}</div>
              {!loading && projects.length === 0 && <p className="py-4 text-sm leading-6 text-ink-soft">{labels.noProjects}</p>}
              <ul className="mt-2 space-y-2">{projects.map((project) => (
                <li key={project.id} className="flex items-center gap-2 border border-line p-2">
                  <button type="button" onClick={() => openProject(project)} className="min-w-0 flex-1 text-right">
                    <span className="block truncate font-bold">{project.title}</span>
                    <span className="block text-xs text-ink-soft">{new Date(project.updatedAt).toLocaleDateString(isFa ? "fa-IR" : "en-GB")}</span>
                  </button>
                  {canEdit && <button type="button" onClick={() => void deleteProject(project.id)} aria-label={labels.remove} className="border border-ink p-2 text-brand-deep"><Trash2 className="h-4 w-4" /></button>}
                </li>
              ))}</ul>
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
