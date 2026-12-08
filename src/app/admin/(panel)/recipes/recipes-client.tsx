"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Download, Eye, EyeOff, LoaderCircle, Pencil, Plus, Search, Trash2, Utensils } from "lucide-react";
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
import { exportToCsv } from "@/lib/admin/csv-export";
import { RECIPE_CSV_HEADERS, recipeCsvRows } from "@/lib/admin/csv-rows";
import { useAdminLang } from "@/lib/admin/use-admin-lang";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AdminEmptyState,
  AdminFilterBar,
  AdminLocaleBadge,
  AdminPageHeader,
} from "@/components/admin/admin-ui";
import { AdminListPagination } from "@/components/admin/admin-list-pagination";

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

const DEFAULT_PAGE_SIZE = 10;

function RecipeRowActions({
  recipe,
  busy,
  disabled,
  mobile = false,
  onVisibility,
  onDelete,
}: {
  recipe: ListItem;
  busy: boolean;
  disabled: boolean;
  mobile?: boolean;
  onVisibility: (recipe: ListItem) => void;
  onDelete: (recipe: ListItem) => void;
}) {
  const { text } = useAdminLang();
  return (
    <div className={mobile ? "grid w-full grid-cols-3 gap-2" : "flex items-center justify-end gap-1.5"}>
      <Button asChild variant="outline" size={mobile ? "sm" : "icon-sm"}>
        <Link href={`/admin/recipes/${recipe.slug}/edit`} aria-label={`${text("ویرایش", "Edit")} ${recipe.titleEn}`} title={text("ویرایش", "Edit")}>
          <Pencil aria-hidden />
          {mobile && <span>{text("ویرایش", "Edit")}</span>}
        </Link>
      </Button>
      <Button
        type="button"
        variant="mustard"
        size={mobile ? "sm" : "icon-sm"}
        disabled={disabled}
        onClick={() => onVisibility(recipe)}
        aria-label={`${recipe.published ? text("مخفی‌سازی", "Hide") : text("انتشار", "Publish")} ${recipe.titleEn}`}
        title={recipe.published ? text("مخفی‌سازی", "Hide") : text("انتشار", "Publish")}
      >
        {busy ? (
          <LoaderCircle className="animate-spin" aria-hidden />
        ) : recipe.published ? (
          <EyeOff aria-hidden />
        ) : (
          <Eye aria-hidden />
        )}
        {mobile && <span>{recipe.published ? text("مخفی‌سازی", "Hide") : text("انتشار", "Publish")}</span>}
      </Button>
      <Button
        type="button"
        variant="destructive"
        size={mobile ? "sm" : "icon-sm"}
        disabled={disabled}
        onClick={() => onDelete(recipe)}
        aria-label={`${text("حذف", "Delete")} ${recipe.titleEn}`}
        title={text("حذف", "Delete")}
      >
        <Trash2 aria-hidden />
        {mobile && <span>{text("حذف", "Delete")}</span>}
      </Button>
    </div>
  );
}

export function RecipesClient({ initial }: { initial: { items: ListItem[]; total: number } }) {
  const { toast } = useToast();
  const { dir, isFa, text, num } = useAdminLang();
  const [items, setItems] = useState(initial.items);
  const [total, setTotal] = useState(initial.total);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [query, setQuery] = useState("");
  const [vertical, setVertical] = useState<string>("all");
  const [verticals, setVerticals] = useState<VerticalOpt[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ListItem | null>(null);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const listAbortRef = useRef<AbortController | null>(null);
  const lastFetchedKey = useRef<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/admin/registries", { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!controller.signal.aborted && d?.verticals) setVerticals(d.verticals);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  const load = useCallback(
    async (p: number, size: number, q: string, v: string) => {
      listAbortRef.current?.abort();
      const controller = new AbortController();
      listAbortRef.current = controller;
      setLoading(true);
      try {
        const params = new URLSearchParams({ page: String(p), pageSize: String(size) });
        if (q) params.set("q", q);
        if (v !== "all") params.set("vertical", v);
        const res = await fetch(`/api/admin/recipes?${params}`, { signal: controller.signal });
        if (controller.signal.aborted) return;
        const data = (await res.json().catch(() => null)) as ({ items: ListItem[]; total: number; error?: string } | null);
        if (controller.signal.aborted) return;
        if (!res.ok) {
          if (res.status === 428 && data?.error === "admin_mfa_required") {
            window.location.replace("/admin/security");
            return;
          }
          if (res.status === 428 && data?.error === "admin_session_refresh_required") {
            window.location.replace("/admin/login?refresh=1");
            return;
          }
          throw new Error(String(res.status));
        }
        if (!data || !Array.isArray(data.items) || typeof data.total !== "number") throw new Error("invalid_response");
        setItems(data.items);
        setTotal(data.total);
      } catch {
        if (!controller.signal.aborted) {
          toast({ title: "List failed", description: "Could not load recipes.", variant: "destructive" });
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    },
    [toast],
  );

  useEffect(() => {
    const key = `${page}:${pageSize}:${query}:${vertical}`;
    if (lastFetchedKey.current === null) {
      lastFetchedKey.current = key;
      return;
    }
    if (lastFetchedKey.current === key) return;
    lastFetchedKey.current = key;
    if (debounce.current) clearTimeout(debounce.current);
    debounce.current = setTimeout(() => void load(page, pageSize, query, vertical), query ? 300 : 0);
    return () => {
      if (debounce.current) clearTimeout(debounce.current);
      listAbortRef.current?.abort();
    };
  }, [page, pageSize, query, vertical, load]);

  async function setVisibility(recipe: ListItem) {
    setBusyId(recipe.id);
    const action = recipe.published ? "unpublish" : "publish";
    try {
      const res = await fetch(`/api/admin/recipes/${encodeURIComponent(recipe.id)}/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locale: "all", action }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        published?: boolean;
        statusFa?: string;
        statusEn?: string;
        error?: string;
      };
      if (!res.ok) {
        toast({
          title: data.error === "publish_incomplete" ? "Recipe is not ready to publish" : "Visibility update failed",
          description: data.error === "publish_incomplete" ? "Complete the required recipe details in the editor first." : undefined,
          variant: "destructive",
        });
        return;
      }
      setItems((current) => current.map((item) => item.id === recipe.id ? {
        ...item,
        published: data.published ?? action === "publish",
        statusFa: data.statusFa ?? item.statusFa,
        statusEn: data.statusEn ?? item.statusEn,
      } : item));
      toast({ title: action === "unpublish" ? "Recipe hidden" : "Recipe published" });
    } catch {
      toast({ title: "Visibility update failed", variant: "destructive" });
    } finally {
      setBusyId(null);
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    const recipe = pendingDelete;
    setBusyId(recipe.id);
    try {
      const res = await fetch(`/api/admin/recipes/${encodeURIComponent(recipe.id)}`, { method: "DELETE" });
      if (!res.ok) throw new Error(String(res.status));
      setItems((current) => current.filter((item) => item.id !== recipe.id));
      setTotal((current) => Math.max(0, current - 1));
      if (items.length === 1 && page > 1) setPage((current) => current - 1);
      setPendingDelete(null);
      toast({ title: "Recipe deleted" });
    } catch {
      toast({ title: "Delete failed", description: "Could not delete this recipe.", variant: "destructive" });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4" dir={dir}>
      <AdminPageHeader
        title={text("دستورپخت‌ها", "Recipes")}
        subtitle={text(`${num(total)} دستور · اطلاعات زنده`, `${String(total).padStart(2, "0")} families · live from PostgreSQL`)}
        actions={
          <>
            <Button
              type="button"
              variant="neutral"
              size="sm"
              onClick={() =>
                exportToCsv(
                  `recipes-${new Date().toISOString().slice(0, 10)}`,
                  [...RECIPE_CSV_HEADERS],
                  recipeCsvRows(items),
                )
              }
              disabled={items.length === 0}
            >
              <Download aria-hidden /> {text("خروجی CSV", "Download CSV")}
            </Button>
            <Button asChild size="sm">
              <Link href="/admin/recipes/new">
                <Plus aria-hidden /> {text("دستور جدید", "New recipe")}
              </Link>
            </Button>
          </>
        }
      />

      <AdminFilterBar>
        <div className="relative min-w-[14rem] flex-1">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" aria-hidden />
          <Input
            type="search"
            value={query}
            onChange={(e) => {
              setPage(1);
              setQuery(e.target.value);
            }}
            placeholder={text("جستجوی عنوان یا اسلاگ دستور…", "Search title fa/en or slug…")}
            aria-label={text("جستجوی دستورپخت‌ها", "Search recipes")}
            className="h-10 ps-9 font-body text-sm"
          />
        </div>
        <Select
          value={vertical}
          onValueChange={(v) => {
            setPage(1);
            setVertical(v);
          }}
        >
          <SelectTrigger aria-label={text("فیلتر دنیا", "Filter by vertical")} size="sm" className="h-10 w-full font-body text-xs font-bold sm:w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="font-body text-xs">
            <SelectItem value="all">{text("همه دنیاها", "ALL WORLDS")}</SelectItem>
            {verticals.map((v) => (
              <SelectItem key={v.id} value={v.id}>
                {isFa ? v.nameFa : v.nameEn.toUpperCase()}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </AdminFilterBar>

      <AdminListPagination page={page} pageSize={pageSize} total={total} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} />

      <ul className="space-y-2 md:hidden" data-mobile-recipe-cards>
        {items.length === 0 && !loading && (
          <li>
            <AdminEmptyState
              icon={<Utensils className="size-6" aria-hidden />}
              message={text("دستوری پیدا نشد.", "No recipes match. Start with + NEW RECIPE.")}
            />
          </li>
        )}
        {items.map((r) => (
          <Surface asChild key={r.id} variant="raised-sm" className="p-3">
            <li>
              <Link href={`/admin/recipes/${r.slug}/edit`} className="block">
                <span dir="rtl" className="block text-sm font-semibold">{r.titleFa}</span>
                <span className="mt-1.5 flex flex-wrap items-center gap-1.5" data-number-locale={isFa ? undefined : "latin"}>
                  <Badge variant="outline" size="xs">{isFa ? r.verticalNameFa : r.verticalNameEn}</Badge>
                  <AdminLocaleBadge label="FA" published={r.statusFa === "published"} />
                  <AdminLocaleBadge label="EN" published={r.statusEn === "published"} />
                  {!r.published && <Badge variant="mustard" size="xs">{text("مخفی", "hidden")}</Badge>}
                  <span dir="ltr" className="ms-auto font-mono text-[10px] tabular-nums text-ink-soft">
                    {r.updatedAt.slice(0, 10)}
                  </span>
                </span>
              </Link>
              <div className="mt-3 border-t border-line pt-2.5">
                <RecipeRowActions recipe={r} mobile busy={busyId === r.id} disabled={busyId !== null} onVisibility={(item) => void setVisibility(item)} onDelete={(item) => setPendingDelete(item)} />
              </div>
            </li>
          </Surface>
        ))}
      </ul>

      <div className="hidden surface-raised min-w-0 overflow-hidden md:block">
        <Table variant="admin" framed={false} className="table-fixed" data-number-locale={isFa ? undefined : "latin"}>
          <caption className="sr-only">{text("دستورپخت‌ها", "Recipe families")}</caption>
          <colgroup>
            <col className="w-[33%]" />
            <col className="w-[12%]" />
            <col className="w-[7%]" />
            <col className="w-[18%]" />
            <col className="w-[13%]" />
            <col className="w-[17%]" />
          </colgroup>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>{text("دستورپخت", "Recipe")}</TableHead>
              <TableHead>{text("دنیا", "World")}</TableHead>
              <TableHead>{text("نسخه", "Var")}</TableHead>
              <TableHead>{text("وضعیت", "Status")}</TableHead>
              <TableHead>{text("به‌روزرسانی", "Updated")}</TableHead>
              <TableHead className="text-end">{text("عملیات", "Actions")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.length === 0 && !loading && (
              <TableRow>
                <TableCell colSpan={6} className="p-4">
                  <AdminEmptyState
                    icon={<Utensils className="size-6" aria-hidden />}
                    message={text("دستوری پیدا نشد.", "No recipes match. Start with + NEW RECIPE.")}
                  />
                </TableCell>
              </TableRow>
            )}
            {items.map((r) => (
              <TableRow key={r.id}>
                <TableCell>
                  <Link href={`/admin/recipes/${r.slug}/edit`} className="group block min-h-[36px]">
                    <span dir="rtl" className="block truncate text-sm font-semibold group-hover:underline">{r.titleFa}</span>
                    <span dir="ltr" className="block truncate font-mono text-[10px] text-ink-soft">
                      {r.titleEn} · /recipes/{r.slug}
                    </span>
                  </Link>
                </TableCell>
                <TableCell>
                  <Badge variant="outline" size="xs">{isFa ? r.verticalNameFa : r.verticalNameEn}</Badge>
                </TableCell>
                <TableCell className="font-mono text-sm font-bold tabular-nums">
                  {num(String(r.variationCount).padStart(2, "0"))}
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap items-center gap-1">
                    <AdminLocaleBadge label="FA" published={r.statusFa === "published"} />
                    <AdminLocaleBadge label="EN" published={r.statusEn === "published"} />
                    {!r.published && <Badge variant="mustard" size="xs">{text("مخفی", "hidden")}</Badge>}
                  </div>
                </TableCell>
                <TableCell dir="ltr" className="font-mono text-[10px] tabular-nums text-ink-soft">
                  {r.updatedAt.slice(0, 16).replace("T", " ")}
                </TableCell>
                <TableCell className="text-end">
                  <RecipeRowActions recipe={r} busy={busyId === r.id} disabled={busyId !== null} onVisibility={(item) => void setVisibility(item)} onDelete={(item) => setPendingDelete(item)} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {loading && (
          <div className="flex items-center justify-center border-t-2 border-line p-2">
            <LoaderCircle className="h-4 w-4 animate-spin text-ink-soft" aria-hidden />
          </div>
        )}
      </div>

      <AdminListPagination page={page} pageSize={pageSize} total={total} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} />

      <AlertDialog open={!!pendingDelete} onOpenChange={(open) => !open && setPendingDelete(null)}>
        <AlertDialogContent className="max-w-sm" dir={dir}>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display text-base font-bold">
              {text("حذف دستورپخت؟", "Delete recipe?")}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs leading-relaxed text-ink-soft">
              {pendingDelete && (
                <>
                  {text("آیا از حذف دائمی", "Delete")}{" "}
                  <strong className="text-ink">«{isFa ? pendingDelete.titleFa : pendingDelete.titleEn}»</strong>{" "}
                  {text("مطمئن هستید؟ تمام وریشن‌ها حذف می‌شوند.", "permanently? All variations will be removed.")}
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{text("انصراف", "Cancel")}</AlertDialogCancel>
            <Button variant="destructive" onClick={() => void confirmDelete()} disabled={busyId !== null}>
              {busyId === pendingDelete?.id ? <LoaderCircle className="animate-spin" aria-hidden /> : text("حذف", "Delete")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
