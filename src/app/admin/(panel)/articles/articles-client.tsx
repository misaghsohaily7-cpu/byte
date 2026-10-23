"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Eye, EyeOff, LoaderCircle, Newspaper, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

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
  const buttonClass = "flex h-10 min-w-0 w-full items-center justify-center gap-1 whitespace-nowrap border-2 border-ink bg-surface px-1 font-mono text-[10px] font-bold uppercase leading-none";
  return (
    <div className={cn("grid grid-cols-3 gap-1.5", mobile ? "w-full" : "ms-auto w-[252px]")}>
      <Button asChild variant="outline" className={buttonClass}>
        <Link href={`/admin/articles/${article.slug}/edit`} aria-label={`Edit ${article.titleEn}`}>
          <Pencil className="h-3.5 w-3.5" aria-hidden /><span>Edit</span>
        </Link>
      </Button>
      <Button
        type="button"
        variant="outline"
        disabled={disabled}
        onClick={() => onVisibility(article)}
        className={cn(buttonClass, "border-mustard text-ink")}
        aria-label={`${article.published ? "Hide" : "Publish"} ${article.titleEn}`}
      >
        {busy ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden /> : article.published ? <EyeOff className="h-3.5 w-3.5" aria-hidden /> : <Eye className="h-3.5 w-3.5" aria-hidden />}
        <span>{article.published ? "Hide" : "Publish"}</span>
      </Button>
      <Button
        type="button"
        variant="outline"
        disabled={disabled}
        onClick={() => onDelete(article)}
        className={cn(buttonClass, "border-brand text-brand-deep")}
        aria-label={`Delete ${article.titleEn}`}
      >
        <Trash2 className="h-3.5 w-3.5" aria-hidden /><span>Delete</span>
      </Button>
    </div>
  );
}

export function ArticlesClient({ initial }: { initial: { items: ListItem[]; total: number } }) {
  const { toast } = useToast();
  const [items, setItems] = useState(initial.items);
  const [total, setTotal] = useState(initial.total);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [vertical, setVertical] = useState("all");
  const [verticals, setVerticals] = useState<VerticalOpt[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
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
        const res = await fetch(`/api/admin/articles?${params}`);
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
    debounce.current = setTimeout(() => void load(page, query, vertical), query ? 300 : 0);
    return () => {
      if (debounce.current) clearTimeout(debounce.current);
    };
  }, [page, query, vertical, load]);

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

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

  async function deleteArticle(article: ListItem) {
    if (!window.confirm(`Delete “${article.titleFa}”? This permanently removes the article.`)) return;
    setBusyId(article.id);
    try {
      const res = await fetch(`/api/admin/articles/${encodeURIComponent(article.id)}`, { method: "DELETE" });
      if (!res.ok) throw new Error(String(res.status));
      setItems((current) => current.filter((item) => item.id !== article.id));
      setTotal((current) => Math.max(0, current - 1));
      if (items.length === 1 && page > 1) setPage((current) => current - 1);
      toast({ title: "Article deleted" });
    } catch {
      toast({ title: "Delete failed", description: "Could not delete this article.", variant: "destructive" });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4" dir="ltr">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-mono text-xl font-bold uppercase tracking-widest">Articles</h1>
          <p className="font-mono text-[11px] uppercase tracking-wider text-ink-soft">
            {String(total).padStart(2, "0")} pieces · the LOG archive
          </p>
        </div>
        <Button
          asChild
          className="flex min-h-[40px] items-center gap-2 border-2 border-ink bg-brand-deep font-mono text-[11px] font-bold uppercase tracking-wider text-surface shadow-hard-sm hover:bg-brand-deep"
        >
          <Link href="/admin/articles/new">
            <Plus className="h-4 w-4" aria-hidden /> New article
          </Link>
        </Button>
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
            aria-label="Search articles"
            className="h-10 surface-raised-sm pl-9 font-mono text-sm"
          />
        </div>
        <Select value={vertical} onValueChange={(v) => { setPage(1); setVertical(v); }}>
          <SelectTrigger aria-label="Filter by vertical" className="h-10 w-40 border-2 border-ink bg-surface font-mono text-[11px] font-bold uppercase">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="border-2 border-ink font-mono text-xs">
            <SelectItem value="all">ALL WORLDS</SelectItem>
            {verticals.map((v) => (
              <SelectItem key={v.id} value={v.id}>{v.nameEn.toUpperCase()}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <ul className="space-y-3 md:hidden" data-mobile-article-cards>
        {items.length === 0 && !loading && (
          <li className="border-2 border-dashed border-line bg-surface p-6 text-center shadow-hard">
            <Newspaper className="mx-auto mb-2 h-6 w-6 text-ink-soft" aria-hidden />
            <p className="font-mono text-xs text-ink-soft">No articles match.</p>
          </li>
        )}
        {items.map((article) => (
          <li key={article.id} className="surface-raised-sm p-3">
            <Link href={`/admin/articles/${article.slug}/edit`} className="block">
              <span dir="rtl" className="block text-sm font-semibold">{article.titleFa}</span>
              <span className="mt-1 block truncate font-mono text-[10px] text-ink-soft">
                {article.titleEn} · /log/{article.slug}
              </span>
              <span className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="border-2 border-ink px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-widest">
                  {article.verticalNameEn}
                </span>
                <StatusChip label="FA" on={article.statusFa === "published"} />
                <StatusChip label="EN" on={article.statusEn === "published"} />
                {!article.published && (
                  <span className="border-2 border-mustard bg-mustard/20 px-1 py-0.5 font-mono text-[9px] font-bold uppercase text-crust">hidden</span>
                )}
                <span className="ms-auto font-mono text-[10px] text-ink-soft">{article.publishDate.slice(0, 10)}</span>
              </span>
            </Link>
            <div className="mt-3 border-t border-line pt-2">
              <ArticleRowActions
                article={article}
                busy={busyId === article.id}
                disabled={busyId !== null}
                mobile
                onVisibility={(item) => void setVisibility(item)}
                onDelete={(item) => void deleteArticle(item)}
              />
            </div>
          </li>
        ))}
      </ul>

      <div className="hidden surface-raised md:block">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <caption className="sr-only">Articles</caption>
            <thead>
              <tr className="border-b-2 border-ink bg-surface-dim text-left">
                <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Article</th>
                <th scope="col" className="hidden px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest md:table-cell">World</th>
                <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Status</th>
                <th scope="col" className="hidden px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest lg:table-cell">Publish date</th>
                <th scope="col" className="px-4 py-2.5 text-right font-mono text-[10px] font-bold uppercase tracking-widest">Actions</th>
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
                    <Newspaper className="mx-auto mb-2 h-6 w-6 text-ink-soft" aria-hidden />
                    <p className="font-mono text-xs text-ink-soft">No articles match.</p>
                  </td>
                </tr>
              )}
              {items.map((a) => (
                <tr key={a.id} className="border-b border-line last:border-b-0 hover:bg-cream/60">
                  <td className="px-4 py-2.5">
                    <Link href={`/admin/articles/${a.slug}/edit`} className="group block min-h-[36px]">
                      <span dir="rtl" className="block truncate text-sm font-semibold group-hover:underline">{a.titleFa}</span>
                      <span className="block truncate font-mono text-[10px] text-ink-soft">{a.titleEn} · /log/{a.slug}</span>
                    </Link>
                  </td>
                  <td className="hidden px-4 py-2.5 md:table-cell">
                    <span className="border-2 border-ink px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-widest">{a.verticalNameEn}</span>
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="flex flex-wrap gap-1">
                      <StatusChip label="FA" on={a.statusFa === "published"} />
                      <StatusChip label="EN" on={a.statusEn === "published"} />
                      {!a.published && (
                        <span className="border-2 border-mustard bg-mustard/20 px-1 py-0.5 font-mono text-[9px] font-bold uppercase text-crust">hidden</span>
                      )}
                    </div>
                  </td>
                  <td className="hidden px-4 py-2.5 font-mono text-[10px] text-ink-soft lg:table-cell">{a.publishDate.slice(0, 10)}</td>
                  <td className="px-4 py-2.5">
                    <ArticleRowActions
                      article={a}
                      busy={busyId === a.id}
                      disabled={busyId !== null}
                      onVisibility={(item) => void setVisibility(item)}
                      onDelete={(item) => void deleteArticle(item)}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {loading && (
          <div className="flex justify-center border-t-2 border-line p-2">
            <LoaderCircle className="h-4 w-4 animate-spin text-ink-soft" aria-hidden />
          </div>
        )}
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
