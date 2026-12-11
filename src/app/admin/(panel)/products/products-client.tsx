"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Eye, EyeOff, LoaderCircle, Package, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Surface } from "@/components/ui/surface";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatProductPrice } from "@/lib/product-pricing";
import { useAdminLang } from "@/lib/admin/use-admin-lang";
import {
  AdminEmptyState,
  AdminFilterBar,
  AdminLocaleBadge,
  AdminPageHeader,
} from "@/components/admin/admin-ui";
import { AdminListPagination } from "@/components/admin/admin-list-pagination";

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

const DEFAULT_PAGE_SIZE = 10;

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
  const { text } = useAdminLang();
  const busyFor = (action: NonNullable<BusyAction>["action"]) =>
    busyAction?.id === product.id && busyAction.action === action;

  return (
    <div className={mobile ? "grid w-full grid-cols-2 gap-2" : "flex items-center justify-end gap-1.5"}>
      <Button asChild variant="outline" size={mobile ? "sm" : "icon-sm"}>
        <Link href={`/admin/products/${product.slug}/edit`} aria-label={`${text("ویرایش", "Edit")} ${product.nameEn}`} title={text("ویرایش", "Edit")}>
          <Pencil aria-hidden />
          {mobile && <span>{text("ویرایش", "Edit")}</span>}
        </Link>
      </Button>
      <Button
        type="button"
        variant="mustard"
        size={mobile ? "sm" : "icon-sm"}
        disabled={disabled}
        onClick={() => onVisibility(product)}
        aria-label={`${product.published ? text("مخفی‌سازی", "Hide") : text("انتشار", "Publish")} ${product.nameEn}`}
        title={product.published ? text("مخفی‌سازی", "Hide") : text("انتشار", "Publish")}
      >
        {busyFor("visibility") ? (
          <LoaderCircle className="animate-spin" aria-hidden />
        ) : product.published ? (
          <EyeOff aria-hidden />
        ) : (
          <Eye aria-hidden />
        )}
        {mobile && <span>{product.published ? text("مخفی‌سازی", "Hide") : text("انتشار", "Publish")}</span>}
      </Button>
      <Button
        type="button"
        variant={product.inStock ? "neutral" : "success"}
        size={mobile ? "sm" : "icon-sm"}
        disabled={disabled}
        onClick={() => onStock(product)}
        aria-label={`${product.inStock ? text("ناموجود کردن", "Mark sold out") : text("موجود کردن", "Restock")} ${product.nameEn}`}
        title={product.inStock ? text("ناموجود کردن", "Mark sold out") : text("موجود کردن", "Restock")}
      >
        {busyFor("stock") ? <LoaderCircle className="animate-spin" aria-hidden /> : <Package aria-hidden />}
        {mobile && <span>{product.inStock ? text("ناموجود کردن", "Sold out") : text("موجود کردن", "Restock")}</span>}
      </Button>
      <Button
        type="button"
        variant="destructive"
        size={mobile ? "sm" : "icon-sm"}
        disabled={disabled}
        onClick={() => onDelete(product)}
        aria-label={`${text("حذف", "Delete")} ${product.nameEn}`}
        title={text("حذف", "Delete")}
      >
        {busyFor("delete") ? <LoaderCircle className="animate-spin" aria-hidden /> : <Trash2 aria-hidden />}
        {mobile && <span>{text("حذف", "Delete")}</span>}
      </Button>
    </div>
  );
}

export function ProductsClient({ initial }: { initial: { items: ListItem[]; total: number } }) {
  const { toast } = useToast();
  const { dir, isFa, text, num } = useAdminLang();
  const [items, setItems] = useState(initial.items);
  const [total, setTotal] = useState(initial.total);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState<BusyAction>(null);
  const [pendingDelete, setPendingDelete] = useState<ListItem | null>(null);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const listAbortRef = useRef<AbortController | null>(null);
  const didMount = useRef(false);

  const load = useCallback(
    async (p: number, size: number, q: string) => {
      listAbortRef.current?.abort();
      const controller = new AbortController();
      listAbortRef.current = controller;
      setLoading(true);
      try {
        const params = new URLSearchParams({ page: String(p), pageSize: String(size) });
        if (q) params.set("q", q);
        const res = await fetch(`/api/admin/products?${params}`, { signal: controller.signal });
        if (controller.signal.aborted) return;
        if (!res.ok) throw new Error();
        const data = (await res.json()) as { items: ListItem[]; total: number };
        if (controller.signal.aborted) return;
        setItems(data.items);
        setTotal(data.total);
      } catch {
        if (!controller.signal.aborted) toast({ title: "List failed", variant: "destructive" });
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    },
    [toast],
  );

  useEffect(() => {
    if (!didMount.current) {
      didMount.current = true;
      return;
    }
    if (debounce.current) clearTimeout(debounce.current);
    debounce.current = setTimeout(() => void load(page, pageSize, query), query ? 300 : 0);
    return () => {
      if (debounce.current) clearTimeout(debounce.current);
      listAbortRef.current?.abort();
    };
  }, [page, pageSize, query, load]);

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

  async function confirmDelete() {
    if (!pendingDelete) return;
    const product = pendingDelete;
    setBusyAction({ id: product.id, action: "delete" });
    try {
      const res = await fetch(`/api/admin/products/${encodeURIComponent(product.id)}`, { method: "DELETE" });
      if (!res.ok) throw new Error("delete_failed");
      setItems((current) => current.filter((item) => item.id !== product.id));
      setTotal((current) => Math.max(0, current - 1));
      if (items.length === 1 && page > 1) setPage((current) => current - 1);
      setPendingDelete(null);
      toast({ title: "Product deleted" });
    } catch {
      toast({ title: "Delete failed", description: "Could not delete this product.", variant: "destructive" });
    } finally {
      setBusyAction(null);
    }
  }

  return (
    <div className="space-y-4" dir={dir}>
      <AdminPageHeader
        title={text("محصولات فروشگاه", "Products")}
        subtitle={text(`${num(total)} محصول · فروشگاه بایت`, `${String(total).padStart(2, "0")} items · pantry`)}
        actions={
          <Button asChild size="sm">
            <Link href="/admin/products/new"><Plus aria-hidden /> {text("محصول جدید", "New product")}</Link>
          </Button>
        }
      />

      <AdminFilterBar>
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" aria-hidden />
          <Input
            type="search"
            value={query}
            onChange={(e) => { setPage(1); setQuery(e.target.value); }}
            placeholder={text("جستجوی نام محصول یا اسلاگ…", "Search name fa/en or slug…")}
            aria-label={text("جستجوی محصولات", "Search products")}
            className="h-10 ps-9 font-body text-sm"
          />
        </div>
      </AdminFilterBar>

      <AdminListPagination page={page} pageSize={pageSize} total={total} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} />

      <ul className="space-y-2 md:hidden" data-mobile-product-cards>
        {items.length === 0 && !loading && (
          <li>
            <AdminEmptyState icon={<Package className="size-6" aria-hidden />} message={text("محصولی پیدا نشد.", "No products match.")} />
          </li>
        )}
        {items.map((product) => (
          <Surface asChild key={product.id} variant="raised-sm" className="p-3">
            <li>
              <Link href={`/admin/products/${product.slug}/edit`} className="block">
                <span dir="rtl" className="block text-sm font-semibold">{product.nameFa}</span>
                <span dir="ltr" className="mt-1 block truncate font-mono text-[10px] text-ink-soft">
                  {product.nameEn} · /shop/{product.slug}
                </span>
                <span className="mt-2 flex flex-wrap items-center gap-1.5" data-number-locale={isFa ? undefined : "latin"}>
                  <AdminLocaleBadge label="FA" published={product.statusFa === "published"} />
                  <AdminLocaleBadge label="EN" published={product.statusEn === "published"} />
                  {!product.published && <Badge variant="mustard" size="xs">{text("مخفی", "hidden")}</Badge>}
                  <Badge variant={product.inStock ? "success" : "brand"} size="xs" className="ms-auto">
                    {product.inStock ? text("موجود", "in stock") : text("ناموجود", "sold out")}
                  </Badge>
                  <span className="w-full text-end font-mono text-xs tabular-nums text-ink">
                    {product.priceAmountToman ? formatProductPrice(BigInt(product.priceAmountToman), isFa) : text("نیازمند قیمت‌گذاری", "Needs price review")}
                  </span>
                </span>
              </Link>
              <div className="mt-3 border-t border-line pt-2.5">
                <ProductRowActions
                  product={product}
                  busyAction={busyAction}
                  disabled={busyAction !== null}
                  mobile
                  onVisibility={(item) => void setVisibility(item)}
                  onStock={(item) => void setStock(item)}
                  onDelete={(item) => setPendingDelete(item)}
                />
              </div>
            </li>
          </Surface>
        ))}
      </ul>

      <Table variant="admin" containerClassName="hidden md:block" className="table-fixed" data-number-locale={isFa ? undefined : "latin"}>
        <colgroup>
          <col className="w-[34%]" />
          <col className="w-[17%]" />
          <col className="w-[18%]" />
          <col className="w-[12%]" />
          <col className="w-[19%]" />
        </colgroup>
        <caption className="sr-only">{text("محصولات", "Products")}</caption>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>{text("محصول", "Product")}</TableHead>
            <TableHead>{text("قیمت", "Price")}</TableHead>
            <TableHead>{text("وضعیت", "Status")}</TableHead>
            <TableHead>{text("موجودی", "Stock")}</TableHead>
            <TableHead className="text-end">{text("عملیات", "Actions")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.length === 0 && !loading && (
            <TableRow>
              <TableCell colSpan={5} className="p-4">
                <AdminEmptyState icon={<Package className="size-6" aria-hidden />} message={text("محصولی پیدا نشد.", "No products match.")} />
              </TableCell>
            </TableRow>
          )}
          {items.map((p) => (
            <TableRow key={p.id}>
              <TableCell>
                <Link href={`/admin/products/${p.slug}/edit`} className="group block min-h-[36px]">
                  <span dir="rtl" className="block truncate text-sm font-semibold group-hover:underline">{p.nameFa}</span>
                  <span dir="ltr" className="block truncate font-mono text-[10px] text-ink-soft">{p.nameEn} · /shop/{p.slug}</span>
                </Link>
              </TableCell>
              <TableCell className="font-mono text-xs tabular-nums">
                {p.priceAmountToman ? formatProductPrice(BigInt(p.priceAmountToman), isFa) : text("نیازمند قیمت‌گذاری", "Needs price review")}
              </TableCell>
              <TableCell>
                <div className="flex flex-wrap gap-1">
                  <AdminLocaleBadge label="FA" published={p.statusFa === "published"} />
                  <AdminLocaleBadge label="EN" published={p.statusEn === "published"} />
                  {!p.published && <Badge variant="mustard" size="xs">{text("مخفی", "hidden")}</Badge>}
                </div>
              </TableCell>
              <TableCell>
                <Badge variant={p.inStock ? "success" : "brand"} size="xs">
                  {p.inStock ? text("موجود", "in stock") : text("ناموجود", "sold out")}
                </Badge>
              </TableCell>
              <TableCell className="text-end">
                <ProductRowActions
                  product={p}
                  busyAction={busyAction}
                  disabled={busyAction !== null}
                  onVisibility={(item) => void setVisibility(item)}
                  onStock={(item) => void setStock(item)}
                  onDelete={(item) => setPendingDelete(item)}
                />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      {loading && (
        <div className="flex justify-center py-2">
          <LoaderCircle className="h-4 w-4 animate-spin text-ink-soft" aria-hidden />
        </div>
      )}

      <AdminListPagination page={page} pageSize={pageSize} total={total} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} />

      <AlertDialog open={!!pendingDelete} onOpenChange={(open) => !open && setPendingDelete(null)}>
        <AlertDialogContent className="max-w-sm" dir={dir}>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display text-base font-bold">
              {text("حذف محصول؟", "Delete product?")}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs leading-relaxed text-ink-soft">
              {pendingDelete && (
                <>
                  {text("آیا از حذف دائمی", "Delete")}{" "}
                  <strong className="text-ink">«{isFa ? pendingDelete.nameFa : pendingDelete.nameEn}»</strong>{" "}
                  {text("مطمئن هستید؟ تمام وریانت‌ها حذف می‌شوند.", "permanently? All variants will be removed.")}
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{text("انصراف", "Cancel")}</AlertDialogCancel>
            <Button variant="destructive" onClick={() => void confirmDelete()} disabled={busyAction !== null}>
              {busyAction?.id === pendingDelete?.id ? <LoaderCircle className="animate-spin" aria-hidden /> : text("حذف", "Delete")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
