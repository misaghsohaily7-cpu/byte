"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { LoaderCircle, Package, Plus, Search } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type ListItem = {
  id: string;
  slug: string;
  nameFa: string;
  nameEn: string;
  verticalNameEn: string | null;
  statusFa: string;
  statusEn: string;
  published: boolean;
  inStock: boolean;
  priceEn: string | null;
};

const PAGE_SIZE = 10;

export function ProductsClient({ initial }: { initial: { items: ListItem[]; total: number } }) {
  const { toast } = useToast();
  const [items, setItems] = useState(initial.items);
  const [total, setTotal] = useState(initial.total);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(
    async (p: number, q: string) => {
      setLoading(true);
      try {
        const params = new URLSearchParams({ page: String(p) });
        if (q) params.set("q", q);
        const res = await fetch(`/api/admin/products?${params}`);
        if (!res.ok) throw new Error();
        const data = (await res.json()) as { items: ListItem[]; total: number };
        setItems(data.items);
        setTotal(data.total);
      } catch {
        toast({ title: "List failed", variant: "destructive" });
      } finally {
        setLoading(false);
      }
    },
    [toast],
  );

  useEffect(() => {
    if (debounce.current) clearTimeout(debounce.current);
    debounce.current = setTimeout(() => void load(page, query), query ? 300 : 0);
    return () => {
      if (debounce.current) clearTimeout(debounce.current);
    };
  }, [page, query, load]);

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-4" dir="ltr">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-mono text-xl font-bold uppercase tracking-widest">Products</h1>
          <p className="font-mono text-[11px] uppercase tracking-wider text-ink-soft">
            {String(total).padStart(2, "0")} items · pantry
          </p>
        </div>
        <Button asChild className="flex min-h-[40px] items-center gap-2 border-2 border-ink bg-brand font-mono text-[11px] font-bold uppercase tracking-wider text-surface shadow-hard-sm hover:bg-brand-deep">
          <Link href="/admin/products/new"><Plus className="h-4 w-4" aria-hidden /> New product</Link>
        </Button>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" aria-hidden />
        <Input type="search" value={query} onChange={(e) => { setPage(1); setQuery(e.target.value); }} placeholder="Search name fa/en or slug…" aria-label="Search products"
          className="h-10 border-2 border-ink bg-surface pl-9 font-mono text-sm shadow-hard-sm" />
      </div>

      <div className="border-2 border-ink bg-surface shadow-hard">
        <div className="max-h-[32rem] overflow-y-auto">
          <table className="w-full border-collapse text-sm">
            <caption className="sr-only">Products</caption>
            <thead>
              <tr className="border-b-2 border-ink bg-surface-dim text-left">
                <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Product</th>
                <th scope="col" className="hidden px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest md:table-cell">Price</th>
                <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Status</th>
                <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Stock</th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 && !loading && (
                <tr><td colSpan={4} className="px-4 py-8 text-center">
                  <Package className="mx-auto mb-2 h-6 w-6 text-ink-soft" aria-hidden />
                  <p className="font-mono text-xs text-ink-soft">No products match.</p>
                </td></tr>
              )}
              {items.map((p) => (
                <tr key={p.id} className="border-b border-line last:border-b-0 hover:bg-cream/60">
                  <td className="px-4 py-2.5">
                    <Link href={`/admin/products/${p.slug}/edit`} className="group block min-h-[36px]">
                      <span dir="rtl" className="block truncate text-sm font-semibold group-hover:underline">{p.nameFa}</span>
                      <span className="block truncate font-mono text-[10px] text-ink-soft">{p.nameEn} · /shop/{p.slug}</span>
                    </Link>
                  </td>
                  <td className="hidden px-4 py-2.5 font-mono text-xs md:table-cell">{p.priceEn ?? "—"}</td>
                  <td className="px-4 py-2.5">
                    <div className="flex flex-wrap gap-1">
                      {([["FA", p.statusFa], ["EN", p.statusEn]] as const).map(([label, st]) => (
                        <span key={label} className={cn("border-2 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-widest", st === "published" ? "border-leaf-deep bg-leaf/10 text-leaf-deep" : "border-line bg-surface-dim text-ink-soft")}>
                          {label} {st === "published" ? "●" : "○"}
                        </span>
                      ))}
                      {!p.published && <span className="border-2 border-mustard bg-mustard/20 px-1 py-0.5 font-mono text-[9px] font-bold uppercase text-crust">hidden</span>}
                    </div>
                  </td>
                  <td className="px-4 py-2.5">
                    <span className={cn("border-2 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-widest", p.inStock ? "border-leaf-deep bg-leaf/10 text-leaf-deep" : "border-brand bg-brand/10 text-brand-deep")}>
                      {p.inStock ? "in stock" : "sold out"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {loading && <div className="flex justify-center border-t-2 border-line p-2"><LoaderCircle className="h-4 w-4 animate-spin text-ink-soft" aria-hidden /></div>}
      </div>

      {pages > 1 && (
        <div className="flex items-center justify-center gap-2" dir="ltr">
          <Button variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="min-h-[36px] border-2 border-ink bg-surface font-mono text-xs uppercase shadow-hard-sm">← prev</Button>
          <span className="font-mono text-xs text-ink-soft">{String(page).padStart(2, "0")} / {String(pages).padStart(2, "0")}</span>
          <Button variant="outline" disabled={page >= pages} onClick={() => setPage((p) => p + 1)} className="min-h-[36px] border-2 border-ink bg-surface font-mono text-xs uppercase shadow-hard-sm">next →</Button>
        </div>
      )}
    </div>
  );
}
