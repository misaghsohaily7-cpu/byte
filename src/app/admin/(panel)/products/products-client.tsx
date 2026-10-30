"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Eye, EyeOff, LoaderCircle, Package, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { formatProductPrice } from "@/lib/product-pricing";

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
  priceAmountToman: string | null;
};

const PAGE_SIZE = 10;

type BusyAction = { id: string; action: "visibility" | "stock" | "delete" } | null;

function ProductRowActions({
  product,
  busyAction,
  disabled,
  mobile = false,
  onVisibility,
  onStock,
  onDelete,
}: {
  product: ListItem;
  busyAction: BusyAction;
  disabled: boolean;
  mobile?: boolean;
  onVisibility: (product: ListItem) => void;
  onStock: (product: ListItem) => void;
  onDelete: (product: ListItem) => void;
}) {
  const buttonClass = cn(
    "flex h-10 min-w-0 w-full items-center justify-center gap-1 whitespace-nowrap border-2 border-ink bg-surface px-1 font-mono text-[10px] font-bold uppercase leading-none",
  );
  const busyFor = (action: NonNullable<BusyAction>["action"]) =>
    busyAction?.id === product.id && busyAction.action === action;

  return (
    <div className={cn("grid grid-cols-2 gap-1.5", mobile ? "w-full" : "ms-auto w-[360px] grid-cols-4")}>
      <Button asChild variant="outline" className={buttonClass}>
        <Link href={`/admin/products/${product.slug}/edit`} aria-label={`Edit ${product.nameEn}`}>
          <Pencil className="h-3.5 w-3.5" aria-hidden /><span>Edit</span>
        </Link>
      </Button>
      <Button
        type="button"
        variant="outline"
        disabled={disabled}
        onClick={() => onVisibility(product)}
        className={cn(buttonClass, "border-mustard text-ink")}
        aria-label={`${product.published ? "Hide" : "Publish"} ${product.nameEn}`}
      >
        {busyFor("visibility") ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden /> : product.published ? <EyeOff className="h-3.5 w-3.5" aria-hidden /> : <Eye className="h-3.5 w-3.5" aria-hidden />}
        <span>{product.published ? "Hide" : "Publish"}</span>
      </Button>
      <Button
        type="button"
        variant="outline"
        disabled={disabled}
        onClick={() => onStock(product)}
        className={cn(buttonClass, product.inStock ? "border-brand text-brand-deep" : "border-leaf-deep text-leaf-deep")}
        aria-label={`${product.inStock ? "Mark sold out" : "Restock"} ${product.nameEn}`}
      >
        {busyFor("stock") ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Package className="h-3.5 w-3.5" aria-hidden />}
        <span>{product.inStock ? "Sold out" : "Restock"}</span>
      </Button>
      <Button
        type="button"
        variant="outline"
        disabled={disabled}
        onClick={() => onDelete(product)}
        className={cn(buttonClass, "border-brand text-brand-deep")}
        aria-label={`Delete ${product.nameEn}`}
      >
        {busyFor("delete") ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Trash2 className="h-3.5 w-3.5" aria-hidden />}
        <span>Delete</span>
      </Button>
    </div>
  );
}

export function ProductsClient({ initial }: { initial: { items: ListItem[]; total: number } }) {
  const { toast } = useToast();
  const [items, setItems] = useState(initial.items);
  const [total, setTotal] = useState(initial.total);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState<BusyAction>(null);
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

  async function setVisibility(product: ListItem) {
    const action = product.published ? "unpublish" : "publish";
    setBusyAction({ id: product.id, action: "visibility" });
    try {
      const res = await fetch(`/api/admin/products/${encodeURIComponent(product.id)}/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locale: "all", action }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        published?: boolean;
        statusFa?: string;
        statusEn?: string;
      };
      if (!res.ok) throw new Error("visibility_update_failed");
      setItems((current) => current.map((item) => item.id === product.id ? {
        ...item,
        published: data.published ?? action === "publish",
        statusFa: data.statusFa ?? item.statusFa,
        statusEn: data.statusEn ?? item.statusEn,
      } : item));
      toast({ title: action === "unpublish" ? "Product hidden" : "Product published" });
    } catch {
      toast({ title: "Visibility update failed", variant: "destructive" });
    } finally {
      setBusyAction(null);
    }
  }

  async function setStock(product: ListItem) {
    const inStock = !product.inStock;
    setBusyAction({ id: product.id, action: "stock" });
    try {
      const res = await fetch(`/api/admin/products/${encodeURIComponent(product.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inStock }),
      });
      if (!res.ok) throw new Error("stock_update_failed");
      setItems((current) => current.map((item) => item.id === product.id ? { ...item, inStock } : item));
      toast({ title: inStock ? "Product restocked" : "Product marked sold out" });
    } catch {
      toast({ title: "Stock update failed", variant: "destructive" });
    } finally {
      setBusyAction(null);
    }
  }

  async function deleteProduct(product: ListItem) {
    if (!window.confirm(`Delete “${product.nameFa}”? This permanently removes the product and its variants.`)) return;
    setBusyAction({ id: product.id, action: "delete" });
    try {
      const res = await fetch(`/api/admin/products/${encodeURIComponent(product.id)}`, { method: "DELETE" });
      if (!res.ok) throw new Error("delete_failed");
      setItems((current) => current.filter((item) => item.id !== product.id));
      setTotal((current) => Math.max(0, current - 1));
      if (items.length === 1 && page > 1) setPage((current) => current - 1);
      toast({ title: "Product deleted" });
    } catch {
      toast({ title: "Delete failed", description: "Could not delete this product.", variant: "destructive" });
    } finally {
      setBusyAction(null);
    }
  }

  return (
    <div className="space-y-4" dir="ltr">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-mono text-xl font-bold uppercase tracking-widest">Products</h1>
          <p className="font-mono text-[11px] uppercase tracking-wider text-ink-soft">
            {String(total).padStart(2, "0")} items · pantry
          </p>
        </div>
        <Button asChild className="flex min-h-[40px] items-center gap-2 border-2 border-ink bg-brand-deep font-mono text-[11px] font-bold uppercase tracking-wider text-surface shadow-hard-sm hover:bg-brand-deep">
          <Link href="/admin/products/new"><Plus className="h-4 w-4" aria-hidden /> New product</Link>
        </Button>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" aria-hidden />
        <Input type="search" value={query} onChange={(e) => { setPage(1); setQuery(e.target.value); }} placeholder="Search name fa/en or slug…" aria-label="Search products"
          className="h-10 surface-raised-sm pl-9 font-mono text-sm" />
      </div>

      <ul className="space-y-3 md:hidden" data-mobile-product-cards>
        {items.length === 0 && !loading && (
          <li className="border-2 border-dashed border-line bg-surface p-6 text-center shadow-hard">
            <Package className="mx-auto mb-2 h-6 w-6 text-ink-soft" aria-hidden />
            <p className="font-mono text-xs text-ink-soft">No products match.</p>
          </li>
        )}
        {items.map((product) => (
          <li key={product.id} className="surface-raised-sm p-3">
            <Link href={`/admin/products/${product.slug}/edit`} className="block">
              <span dir="rtl" className="block text-sm font-semibold">{product.nameFa}</span>
              <span className="mt-1 block truncate font-mono text-[10px] text-ink-soft">
                {product.nameEn} · /shop/{product.slug}
              </span>
              <span className="mt-2 flex flex-wrap items-center gap-1.5">
                {([["FA", product.statusFa], ["EN", product.statusEn]] as const).map(([label, status]) => (
                  <span key={label} className={cn("border-2 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-widest", status === "published" ? "border-leaf-deep bg-leaf/10 text-leaf-deep" : "border-line bg-surface-dim text-ink-soft")}>
                    {label} {status === "published" ? "●" : "○"}
                  </span>
                ))}
                {!product.published && <span className="border-2 border-mustard bg-mustard/20 px-1 py-0.5 font-mono text-[9px] font-bold uppercase text-crust">hidden</span>}
                <span className={cn("ms-auto border-2 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-widest", product.inStock ? "border-leaf-deep bg-leaf/10 text-leaf-deep" : "border-brand bg-brand/10 text-brand-deep")}>
                  {product.inStock ? "in stock" : "sold out"}
                </span>
                <span className="w-full text-right font-mono text-xs">{product.priceAmountToman ? formatProductPrice(BigInt(product.priceAmountToman), false) : "Needs price review"}</span>
              </span>
            </Link>
            <div className="mt-3 border-t border-line pt-2">
              <ProductRowActions
                product={product}
                busyAction={busyAction}
                disabled={busyAction !== null}
                mobile
                onVisibility={(item) => void setVisibility(item)}
                onStock={(item) => void setStock(item)}
                onDelete={(item) => void deleteProduct(item)}
              />
            </div>
          </li>
        ))}
      </ul>

      <div className="hidden surface-raised md:block">
        <div className="overflow-x-auto">
        <div className="max-h-[32rem] overflow-y-auto">
          <table className="w-full min-w-[780px] border-collapse text-sm">
            <caption className="sr-only">Products</caption>
            <thead>
              <tr className="border-b-2 border-ink bg-surface-dim text-left">
                <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Product</th>
                <th scope="col" className="hidden px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest md:table-cell">Price</th>
                <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Status</th>
                <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Stock</th>
                <th scope="col" className="px-4 py-2.5 text-right font-mono text-[10px] font-bold uppercase tracking-widest">Actions</th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 && !loading && (
                <tr><td colSpan={5} className="px-4 py-8 text-center">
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
                  <td className="hidden px-4 py-2.5 font-mono text-xs md:table-cell">{p.priceAmountToman ? formatProductPrice(BigInt(p.priceAmountToman), false) : "Needs price review"}</td>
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
                  <td className="px-4 py-2.5">
                    <ProductRowActions
                      product={p}
                      busyAction={busyAction}
                      disabled={busyAction !== null}
                      onVisibility={(item) => void setVisibility(item)}
                      onStock={(item) => void setStock(item)}
                      onDelete={(item) => void deleteProduct(item)}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </div>
        {loading && <div className="flex justify-center border-t-2 border-line p-2"><LoaderCircle className="h-4 w-4 animate-spin text-ink-soft" aria-hidden /></div>}
      </div>

      {pages > 1 && (
        <div className="flex items-center justify-center gap-2" dir="ltr">
          <Button variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="min-h-[36px] surface-raised-sm font-mono text-xs uppercase">← prev</Button>
          <span className="font-mono text-xs text-ink-soft">{String(page).padStart(2, "0")} / {String(pages).padStart(2, "0")}</span>
          <Button variant="outline" disabled={page >= pages} onClick={() => setPage((p) => p + 1)} className="min-h-[36px] surface-raised-sm font-mono text-xs uppercase">next →</Button>
        </div>
      )}
    </div>
  );
}
