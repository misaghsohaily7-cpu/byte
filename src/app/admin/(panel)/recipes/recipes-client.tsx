"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Download, LoaderCircle, Plus, Search, Utensils } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { exportToCsv } from "@/lib/admin/csv-export";
import { RECIPE_CSV_HEADERS, recipeCsvRows } from "@/lib/admin/csv-rows";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

/**
 * Recipes LIST (R4b-1) — title fa/en, vertical, variation count, per-locale
 * status chips, updated, search + vertical filter + pagination.
 * ≤2 server queries per page fetch (list + count); verticals come from the
 * registries endpoint (client-side once).
 */

type ListItem = {
  id: string;
  slug: string;
  titleFa: string;
  titleEn: string;
  verticalNameFa: string;
  verticalNameEn: string;
  statusFa: string;
  statusEn: string;
  published: boolean;
  variationCount: number;
  updatedAt: string;
  /** Rail E9 — stored nutritionJson.calories (nullable) */
  calories: number | null;
};

type VerticalOpt = { id: string; nameFa: string; nameEn: string };

const PAGE_SIZE = 10;

function StatusChip({ label, on }: { label: string; on: boolean }) {
  return (
    <span
      className={cn(
        "shrink-0 border-2 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-widest",
        on ? "border-leaf-deep bg-leaf/10 text-leaf-deep" : "border-line bg-surface-dim text-ink-soft",
      )}
    >
      {label} {on ? "●" : "○"}
    </span>
  );
}

export function RecipesClient({ initial }: { initial: { items: ListItem[]; total: number } }) {
  const { toast } = useToast();
  const [items, setItems] = useState(initial.items);
  const [total, setTotal] = useState(initial.total);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [vertical, setVertical] = useState<string>("all");
  const [verticals, setVerticals] = useState<VerticalOpt[]>([]);
  const [loading, setLoading] = useState(false);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    fetch("/api/admin/registries")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d?.verticals && setVerticals(d.verticals))
      .catch(() => undefined);
  }, []);

  const load = useCallback(
    async (p: number, q: string, v: string) => {
      setLoading(true);
      try {
        const params = new URLSearchParams({ page: String(p) });
        if (q) params.set("q", q);
        if (v !== "all") params.set("vertical", v);
        const res = await fetch(`/api/admin/recipes?${params}`);
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as { items: ListItem[]; total: number };
        setItems(data.items);
        setTotal(data.total);
      } catch {
        toast({ title: "List failed", description: "Could not load recipes.", variant: "destructive" });
      } finally {
        setLoading(false);
      }
    },
    [toast],
  );

  useEffect(() => {
    if (debounce.current) clearTimeout(debounce.current);
    debounce.current = setTimeout(() => void load(page, query, vertical), query ? 300 : 0);
    return () => {
      if (debounce.current) clearTimeout(debounce.current);
    };
  }, [page, query, vertical, load]);

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-4" dir="ltr">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-mono text-xl font-bold uppercase tracking-widest">Recipes</h1>
          <p className="font-mono text-[11px] uppercase tracking-wider text-ink-soft">
            {String(total).padStart(2, "0")} families · live from PostgreSQL
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              exportToCsv(
                `recipes-${new Date().toISOString().slice(0, 10)}`,
                [...RECIPE_CSV_HEADERS],
                recipeCsvRows(items),
              )
            }
            disabled={items.length === 0}
            className="flex min-h-[40px] items-center gap-2 border-2 border-ink bg-surface font-mono text-[11px] font-bold uppercase tracking-wider shadow-hard-sm hover:bg-surface-dim disabled:opacity-50"
          >
            <Download className="h-4 w-4" aria-hidden /> Download CSV
          </Button>
          <Button
            asChild
            className="flex min-h-[40px] items-center gap-2 border-2 border-ink bg-brand font-mono text-[11px] font-bold uppercase tracking-wider text-surface shadow-hard-sm hover:bg-brand-deep"
          >
            <Link href="/admin/recipes/new">
              <Plus className="h-4 w-4" aria-hidden /> New recipe
            </Link>
          </Button>
        </div>
      </div>

      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" aria-hidden />
          <Input
            type="search"
            value={query}
            onChange={(e) => {
              setPage(1);
              setQuery(e.target.value);
            }}
            placeholder="Search title fa/en or slug…"
            aria-label="Search recipes"
            className="h-10 border-2 border-ink bg-surface pl-9 font-mono text-sm shadow-hard-sm"
          />
        </div>
        <Select
          value={vertical}
          onValueChange={(v) => {
            setPage(1);
            setVertical(v);
          }}
        >
          <SelectTrigger aria-label="Filter by vertical" className="h-10 w-40 border-2 border-ink bg-surface font-mono text-[11px] font-bold uppercase tracking-wider">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="border-2 border-ink font-mono text-xs">
            <SelectItem value="all">ALL WORLDS</SelectItem>
            {verticals.map((v) => (
              <SelectItem key={v.id} value={v.id}>
                {v.nameEn.toUpperCase()}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* D3 — below md: a stacked card list (the table truncates Persian
          titles at 375px); md+ keeps the table */}
      <ul className="space-y-3 md:hidden" data-mobile-recipe-cards>
        {items.length === 0 && !loading && (
          <li className="border-2 border-dashed border-line bg-surface p-6 text-center shadow-hard">
            <Utensils className="mx-auto mb-2 h-6 w-6 text-ink-soft" aria-hidden />
            <p className="font-mono text-xs text-ink-soft">No recipes match. Start with + NEW RECIPE.</p>
          </li>
        )}
        {items.map((r) => (
          <li key={r.id}>
            <Link
              href={`/admin/recipes/${r.slug}/edit`}
              className="block border-2 border-ink bg-surface p-3 shadow-hard-sm"
            >
              <span dir="rtl" className="block text-sm font-semibold">{r.titleFa}</span>
              <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <span className="border-2 border-ink px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-widest">
                  {r.verticalNameEn}
                </span>
                <StatusChip label="FA" on={r.statusFa === "published"} />
                <StatusChip label="EN" on={r.statusEn === "published"} />
                {!r.published && (
                  <span className="border-2 border-mustard bg-mustard/20 px-1 py-0.5 font-mono text-[9px] font-bold uppercase tracking-widest text-crust">
                    hidden
                  </span>
                )}
                <span className="ms-auto font-mono text-[10px] text-ink-soft">
                  {r.updatedAt.slice(0, 10)}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <div className="hidden border-2 border-ink bg-surface shadow-hard md:block">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <caption className="sr-only">Recipe families</caption>
            <thead>
              <tr className="border-b-2 border-ink bg-surface-dim text-left">
                <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Recipe</th>
                <th scope="col" className="hidden px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest md:table-cell">World</th>
                <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Var</th>
                <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Status</th>
                <th scope="col" className="hidden px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest lg:table-cell">Updated</th>
              </tr>
            </thead>
          </table>
        </div>
        <div className="max-h-[32rem] overflow-y-auto">
          <table className="w-full border-collapse text-sm">
            <tbody>
              {items.length === 0 && !loading && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center">
                    <Utensils className="mx-auto mb-2 h-6 w-6 text-ink-soft" aria-hidden />
                    <p className="font-mono text-xs text-ink-soft">
                      No recipes match. Start with + NEW RECIPE.
                    </p>
                  </td>
                </tr>
              )}
              {items.map((r) => (
                <tr key={r.id} className="border-b border-line last:border-b-0 hover:bg-cream/60">
                  <td className="px-4 py-2.5">
                    <Link href={`/admin/recipes/${r.slug}/edit`} className="group block min-h-[36px]">
                      <span dir="rtl" className="block truncate text-sm font-semibold group-hover:underline">{r.titleFa}</span>
                      <span className="block truncate font-mono text-[10px] text-ink-soft">
                        {r.titleEn} · /recipes/{r.slug}
                      </span>
                    </Link>
                  </td>
                  <td className="hidden px-4 py-2.5 md:table-cell">
                    <span className="border-2 border-ink px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-widest">
                      {r.verticalNameEn}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 font-mono text-sm">{String(r.variationCount).padStart(2, "0")}</td>
                  <td className="px-4 py-2.5">
                    <div className="flex flex-wrap items-center gap-1">
                      <StatusChip label="FA" on={r.statusFa === "published"} />
                      <StatusChip label="EN" on={r.statusEn === "published"} />
                      {!r.published && (
                        <span className="border-2 border-mustard bg-mustard/20 px-1 py-0.5 font-mono text-[9px] font-bold uppercase tracking-widest text-crust">
                          hidden
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="hidden px-4 py-2.5 font-mono text-[10px] text-ink-soft lg:table-cell">
                    {r.updatedAt.slice(0, 16).replace("T", " ")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {loading && (
          <div className="flex items-center justify-center border-t-2 border-line p-2">
            <LoaderCircle className="h-4 w-4 animate-spin text-ink-soft" aria-hidden />
          </div>
        )}
      </div>

      {pages > 1 && (
        <div className="flex items-center justify-center gap-2" dir="ltr">
          <Button
            variant="outline"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="min-h-[36px] border-2 border-ink bg-surface font-mono text-xs uppercase shadow-hard-sm"
          >
            ← prev
          </Button>
          <span className="font-mono text-xs text-ink-soft">
            {String(page).padStart(2, "0")} / {String(pages).padStart(2, "0")}
          </span>
          <Button
            variant="outline"
            disabled={page >= pages}
            onClick={() => setPage((p) => p + 1)}
            className="min-h-[36px] border-2 border-ink bg-surface font-mono text-xs uppercase shadow-hard-sm"
          >
            next →
          </Button>
        </div>
      )}
    </div>
  );
}
