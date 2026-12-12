"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Eye, EyeOff, LoaderCircle, Newspaper, Pencil, Plus, Search, Trash2 } from "lucide-react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Surface } from "@/components/ui/surface";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAdminLang } from "@/lib/admin/use-admin-lang";
import { ARTICLE_TYPES } from "@/lib/article-types";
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
  titleFa: string;
  titleEn: string;
  verticalNameEn: string;
  statusFa: string;
  statusEn: string;
  published: boolean;
  publishDate: string;
};

type VerticalOpt = { id: string; nameFa: string; nameEn: string };

const DEFAULT_PAGE_SIZE = 10;

function ArticleRowActions({
  article,
  busy,
  disabled,
  mobile = false,
  onVisibility,
  onDelete,
}: {
  article: ListItem;
  busy: boolean;
  disabled: boolean;
  mobile?: boolean;
  onVisibility: (article: ListItem) => void;
  onDelete: (article: ListItem) => void;
}) {
  const { text } = useAdminLang();
  return (
    <div className={mobile ? "grid w-full grid-cols-3 gap-2" : "flex items-center justify-end gap-1.5"}>
      <Button asChild variant="outline" size={mobile ? "sm" : "icon-sm"}>
        <Link href={`/admin/articles/${article.slug}/edit`} aria-label={`${text("ویرایش", "Edit")} ${article.titleEn}`} title={text("ویرایش", "Edit")}>
          <Pencil aria-hidden />
          {mobile && <span>{text("ویرایش", "Edit")}</span>}
        </Link>
      </Button>
      <Button
        type="button"
        variant="mustard"
        size={mobile ? "sm" : "icon-sm"}
        disabled={disabled}
        onClick={() => onVisibility(article)}
        aria-label={`${article.published ? text("مخفی‌سازی", "Hide") : text("انتشار", "Publish")} ${article.titleEn}`}
        title={article.published ? text("مخفی‌سازی", "Hide") : text("انتشار", "Publish")}
      >
        {busy ? (
          <LoaderCircle className="animate-spin" aria-hidden />
        ) : article.published ? (
          <EyeOff aria-hidden />
        ) : (
          <Eye aria-hidden />
        )}
        {mobile && <span>{article.published ? text("مخفی‌سازی", "Hide") : text("انتشار", "Publish")}</span>}
      </Button>
      <Button
        type="button"
        variant="destructive"
        size={mobile ? "sm" : "icon-sm"}
        disabled={disabled}
        onClick={() => onDelete(article)}
        aria-label={`${text("حذف", "Delete")} ${article.titleEn}`}
        title={text("حذف", "Delete")}
      >
        <Trash2 aria-hidden />
        {mobile && <span>{text("حذف", "Delete")}</span>}
      </Button>
    </div>
  );
}

export function ArticlesClient({
  initial,
  mode = "articles",
}: {
  initial: { items: ListItem[]; total: number };
  mode?: "articles" | "videos";
}) {
  const isVideoMode = mode === "videos";
  const { toast } = useToast();
  const { dir, isFa, text, num } = useAdminLang();
  const [items, setItems] = useState(initial.items);
  const [total, setTotal] = useState(initial.total);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [query, setQuery] = useState("");
  const [vertical, setVertical] = useState("all");
  const [articleType, setArticleType] = useState("all");
  const [verticals, setVerticals] = useState<VerticalOpt[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ListItem | null>(null);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const listAbortRef = useRef<AbortController | null>(null);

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
    async (p: number, size: number, q: string, v: string, t: string) => {
      listAbortRef.current?.abort();
      const controller = new AbortController();
      listAbortRef.current = controller;
      setLoading(true);
      try {
        const params = new URLSearchParams({ page: String(p), pageSize: String(size) });
        if (isVideoMode) params.set("tag", "video");
        else if (t !== "all") params.set("tag", t);
        if (q) params.set("q", q);
        if (v !== "all") params.set("vertical", v);
        const res = await fetch(`/api/admin/articles?${params}`, { signal: controller.signal });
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
    [isVideoMode, toast],
  );

  const lastFetchedKey = useRef<string | null>(null);

  useEffect(() => {
    const key = `${page}:${pageSize}:${query}:${vertical}:${articleType}`;
    if (lastFetchedKey.current === null) {
      lastFetchedKey.current = key;
      return;
    }
    if (lastFetchedKey.current === key) return;
    lastFetchedKey.current = key;
    if (debounce.current) clearTimeout(debounce.current);
    debounce.current = setTimeout(
      () => void load(page, pageSize, query, vertical, articleType),
      query ? 300 : 0,
    );
    return () => {
      if (debounce.current) clearTimeout(debounce.current);
      listAbortRef.current?.abort();
    };
  }, [page, pageSize, query, vertical, articleType, load]);

  async function setVisibility(article: ListItem) {
    setBusyId(article.id);
    const action = article.published ? "unpublish" : "publish";
    try {
      const res = await fetch(`/api/admin/articles/${encodeURIComponent(article.id)}/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locale: "all", action }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        published?: boolean;
        statusFa?: string;
        statusEn?: string;
      };
      if (!res.ok) {
        toast({ title: "Visibility update failed", variant: "destructive" });
        return;
      }
      setItems((current) => current.map((item) => item.id === article.id ? {
        ...item,
        published: data.published ?? action === "publish",
        statusFa: data.statusFa ?? item.statusFa,
        statusEn: data.statusEn ?? item.statusEn,
      } : item));
      toast({ title: action === "unpublish" ? "Article hidden" : "Article published" });
    } catch {
      toast({ title: "Visibility update failed", variant: "destructive" });
    } finally {
      setBusyId(null);
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    const article = pendingDelete;
    setBusyId(article.id);
    try {
      const res = await fetch(`/api/admin/articles/${encodeURIComponent(article.id)}`, { method: "DELETE" });
      if (!res.ok) throw new Error(String(res.status));
      setItems((current) => current.filter((item) => item.id !== article.id));
      setTotal((current) => Math.max(0, current - 1));
      if (items.length === 1 && page > 1) setPage((current) => current - 1);
      setPendingDelete(null);
      toast({ title: "Article deleted" });
    } catch {
      toast({ title: "Delete failed", description: "Could not delete this article.", variant: "destructive" });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4" dir={dir}>
      <AdminPageHeader
        title={isVideoMode ? text("ویدیوها", "Videos") : text("مقاله‌ها", "Articles")}
        subtitle={
          isVideoMode
            ? text(`${num(total)} ویدیو · مدیریت بخش ویدیوها`, `${String(total).padStart(2, "0")} videos · tagged video`)
            : text(`${num(total)} مقاله · مجله و دسته‌بندی تحریریه`, `${String(total).padStart(2, "0")} pieces · categorized articles`)
        }
        actions={
          <Button asChild size="sm">
            <Link href={isVideoMode ? "/admin/articles/new?type=video" : "/admin/articles/new"}>
              <Plus aria-hidden />{" "}
              {isVideoMode ? text("ویدیوی جدید", "New video") : text("مقاله جدید", "New article")}
            </Link>
          </Button>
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
            placeholder={text("جستجوی عنوان یا اسلاگ مقاله…", "Search title fa/en or slug…")}
            aria-label={text("جستجوی مقاله‌ها", "Search articles")}
            className="h-10 ps-9 font-body text-sm"
          />
        </div>
        <Select value={vertical} onValueChange={(v) => { setPage(1); setVertical(v); }}>
          <SelectTrigger aria-label={text("فیلتر دنیا", "Filter by vertical")} size="sm" className="h-10 w-full font-body text-xs font-bold sm:w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="font-body text-xs">
            <SelectItem value="all">{text("همه دنیاها", "ALL WORLDS")}</SelectItem>
            {verticals.map((v) => (
              <SelectItem key={v.id} value={v.id}>{isFa ? v.nameFa : v.nameEn.toUpperCase()}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        {!isVideoMode && (
          <Select value={articleType} onValueChange={(next) => { setPage(1); setArticleType(next); }}>
            <SelectTrigger aria-label={text("دسته‌بندی مقاله", "Filter by category")} size="sm" className="h-10 w-full font-body text-xs font-bold sm:w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="font-body text-xs">
              <SelectItem value="all">{text("همهٔ دسته‌ها", "ALL CATEGORIES")}</SelectItem>
              {ARTICLE_TYPES.map((t) => (
                <SelectItem key={t.slug} value={t.slug}>{isFa ? t.nameFa : t.nameEn.toUpperCase()}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </AdminFilterBar>

      <AdminListPagination page={page} pageSize={pageSize} total={total} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} />

      <ul className="space-y-2 md:hidden" data-mobile-article-cards>
        {items.length === 0 && !loading && (
          <li>
            <AdminEmptyState
              icon={<Newspaper className="size-6" aria-hidden />}
              message={
                isVideoMode
                  ? text("ویدیویی پیدا نشد.", "No videos match.")
                  : text("مقاله‌ای پیدا نشد.", "No articles match.")
              }
            />
          </li>
        )}
        {items.map((article) => (
          <Surface asChild key={article.id} variant="raised-sm" className="p-3">
            <li>
              <Link href={`/admin/articles/${article.slug}/edit`} className="block">
                <span dir="rtl" className="block text-sm font-semibold">{article.titleFa}</span>
                <span dir="ltr" className="mt-1 block truncate font-mono text-[10px] text-ink-soft">
                  {article.titleEn} · /log/{article.slug}
                </span>
                <span className="mt-2 flex flex-wrap items-center gap-1.5" data-number-locale={isFa ? undefined : "latin"}>
                  <Badge variant="outline" size="xs">{article.verticalNameEn}</Badge>
                  <AdminLocaleBadge label="FA" published={article.statusFa === "published"} />
                  <AdminLocaleBadge label="EN" published={article.statusEn === "published"} />
                  {!article.published && <Badge variant="mustard" size="xs">{text("مخفی", "hidden")}</Badge>}
                  <span dir="ltr" className="ms-auto font-mono text-[10px] tabular-nums text-ink-soft">{article.publishDate.slice(0, 10)}</span>
                </span>
              </Link>
              <div className="mt-3 border-t border-line pt-2.5">
                <ArticleRowActions
                  article={article}
                  busy={busyId === article.id}
                  disabled={busyId !== null}
                  mobile
                  onVisibility={(item) => void setVisibility(item)}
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
          <col className="w-[12%]" />
          <col className="w-[19%]" />
          <col className="w-[14%]" />
          <col className="w-[21%]" />
        </colgroup>
        <caption className="sr-only">{text("مقاله‌ها", "Articles")}</caption>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>{text("مقاله", "Article")}</TableHead>
            <TableHead>{text("دنیا", "World")}</TableHead>
            <TableHead>{text("وضعیت", "Status")}</TableHead>
            <TableHead>{text("تاریخ انتشار", "Publish date")}</TableHead>
            <TableHead className="text-end">{text("عملیات", "Actions")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.length === 0 && !loading && (
            <TableRow>
              <TableCell colSpan={5} className="p-4">
                <AdminEmptyState
                  icon={<Newspaper className="size-6" aria-hidden />}
                  message={
                    isVideoMode
                      ? text("ویدیویی پیدا نشد.", "No videos match.")
                      : text("مقاله‌ای پیدا نشد.", "No articles match.")
                  }
            />
              </TableCell>
            </TableRow>
          )}
          {items.map((a) => (
            <TableRow key={a.id}>
              <TableCell>
                <Link href={`/admin/articles/${a.slug}/edit`} className="group block min-h-[36px]">
                  <span dir="rtl" className="block truncate text-sm font-semibold group-hover:underline">{a.titleFa}</span>
                  <span dir="ltr" className="block truncate font-mono text-[10px] text-ink-soft">{a.titleEn} · /log/{a.slug}</span>
                </Link>
              </TableCell>
              <TableCell>
                <Badge variant="outline" size="xs">{a.verticalNameEn}</Badge>
              </TableCell>
              <TableCell>
                <div className="flex flex-wrap gap-1">
                  <AdminLocaleBadge label="FA" published={a.statusFa === "published"} />
                  <AdminLocaleBadge label="EN" published={a.statusEn === "published"} />
                  {!a.published && <Badge variant="mustard" size="xs">{text("مخفی", "hidden")}</Badge>}
                </div>
              </TableCell>
              <TableCell dir="ltr" className="font-mono text-[10px] tabular-nums text-ink-soft">{a.publishDate.slice(0, 10)}</TableCell>
              <TableCell className="text-end">
                <ArticleRowActions
                  article={a}
                  busy={busyId === a.id}
                  disabled={busyId !== null}
                  onVisibility={(item) => void setVisibility(item)}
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
              {text("حذف مقاله؟", "Delete article?")}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs leading-relaxed text-ink-soft">
              {pendingDelete && (
                <>
                  {text("آیا از حذف دائمی", "Delete")}{" "}
                  <strong className="text-ink">«{isFa ? pendingDelete.titleFa : pendingDelete.titleEn}»</strong>{" "}
                  {text("مطمئن هستید؟", "permanently?")}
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
