"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, MessageSquare, Trash2, EyeOff } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Surface } from "@/components/ui/surface";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  AdminEmptyState,
  AdminErrorCard,
  AdminLoadingCard,
  AdminPageHeader,
} from "@/components/admin/admin-ui";
import { AdminListPagination, sliceAdminPage } from "@/components/admin/admin-list-pagination";
import { useAdminLang } from "@/lib/admin/use-admin-lang";

/**
 * COMMENTS moderation (R5a item 4) — status filter tabs (ALL / PUBLISHED /
 * HIDDEN with live counts), approve (publish) / hide toggles, DELETE with
 * a confirm modal. Every mutation hits /api/admin/comments/[id]; the API
 * route runs the revalidate engine after each write, and the nav badge
 * refreshes via the byte:comments-updated event.
 */

type CommentRow = {
  id: string;
  text: string;
  status: "published" | "hidden";
  createdAt: string;
  authorName: string;
  authorEmail: string;
  authorRole: string;
  contentType: "article" | "variation";
  contentId: string;
  contentTitleFa: string | null;
  contentTitleEn: string | null;
};

type Counts = { all: number; published: number; hidden: number };

type Filter = "all" | "published" | "hidden";

const FILTERS: { key: Filter; fa: string; en: string }[] = [
  { key: "all", fa: "همه", en: "ALL" },
  { key: "published", fa: "منتشرشده", en: "PUBLISHED" },
  { key: "hidden", fa: "در انتظار / مخفی", en: "HIDDEN" },
];

export function CommentsClient() {
  const { toast } = useToast();
  const { dir, isFa, text, num } = useAdminLang();
  const [rows, setRows] = useState<CommentRow[]>([]);
  const [counts, setCounts] = useState<Counts>({ all: 0, published: 0, hidden: 0 });
  const [filter, setFilter] = useState<Filter>("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<CommentRow | null>(null);

  const load = useCallback(async (f: Filter) => {
    try {
      const res = await fetch(`/api/admin/comments?status=${f}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`Failed to load comments (${res.status})`);
      const data = (await res.json()) as { rows?: CommentRow[]; counts?: Counts };
      setLoadError(null);
      setRows(data.rows ?? []);
      if (data.counts) setCounts(data.counts);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Failed to load comments");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/admin/comments?status=${filter}`, { cache: "no-store", signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(`Failed to load comments (${res.status})`);
        return (await res.json()) as { rows?: CommentRow[]; counts?: Counts };
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        setLoadError(null);
        setRows(data.rows ?? []);
        if (data.counts) setCounts(data.counts);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setLoadError(err instanceof Error ? err.message : "Failed to load comments");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => {
      controller.abort();
    };
  }, [filter]);

  function retryLoad() {
    setLoading(true);
    setLoadError(null);
    void load(filter);
  }

  const safePage = Math.min(page, Math.max(1, Math.ceil(rows.length / pageSize)));
  const visibleRows = useMemo(() => sliceAdminPage(rows, safePage, pageSize), [rows, safePage, pageSize]);

  /** optimistic-free status flip; API revalidates the public surface */
  async function flip(row: CommentRow, status: "published" | "hidden") {
    setBusy(row.id);
    try {
      const res = await fetch(`/api/admin/comments/${row.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (res.ok) {
        toast({ title: status === "published" ? text("دیدگاه تأیید و منتشر شد", "Comment approved") : text("دیدگاه مخفی شد", "Comment hidden") });
        await load(filter);
        window.dispatchEvent(new Event("byte:comments-updated"));
      } else {
        toast({ title: text("به‌روزرسانی ناموفق بود", "Update failed"), variant: "destructive" });
      }
    } finally {
      setBusy(null);
    }
  }

  async function doDelete() {
    if (!pendingDelete) return;
    setBusy(pendingDelete.id);
    try {
      const res = await fetch(`/api/admin/comments/${pendingDelete.id}`, { method: "DELETE" });
      if (res.ok) {
        toast({ title: text("دیدگاه حذف شد", "Comment deleted") });
        setPendingDelete(null);
        await load(filter);
        window.dispatchEvent(new Event("byte:comments-updated"));
      } else {
        toast({ title: text("حذف ناموفق بود", "Delete failed"), variant: "destructive" });
      }
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-6" dir={dir} data-number-locale={isFa ? undefined : "latin"}>
      <AdminPageHeader
        title={text("دیدگاه‌ها", "Comments")}
        subtitle={text("صف بررسی · نظرات جدید مخفی هستند تا توسط مدیر منتشر شوند", "moderation queue · readers land HIDDEN · staff publish instantly")}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="success" size="sm" className="font-body">
              {num(counts.published)} {text("منتشرشده", "live")}
            </Badge>
            <Badge variant="mustard" size="sm" className="font-body">
              {num(counts.hidden)} {text("در انتظار", "pending")}
            </Badge>
          </div>
        }
      />

      <Tabs
        value={filter}
        onValueChange={(value) => {
          setPage(1);
          setLoading(true);
          setFilter(value as Filter);
        }}
      >
        <TabsList aria-label={text("فیلتر وضعیت", "Status filter")}>
          {FILTERS.map((f) => {
            const count = f.key === "all" ? counts.all : f.key === "published" ? counts.published : counts.hidden;
            return (
              <TabsTrigger key={f.key} value={f.key} className="gap-2 font-body text-xs font-bold">
                {isFa ? f.fa : f.en}
                <Badge variant={filter === f.key ? "default" : "muted"} size="xs">
                  {num(count)}
                </Badge>
              </TabsTrigger>
            );
          })}
        </TabsList>
      </Tabs>

      <AdminListPagination page={safePage} pageSize={pageSize} total={rows.length} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} />

      {loadError && <AdminErrorCard message={loadError} onRetry={retryLoad} />}

      {/* list */}
      {loading ? (
        <AdminLoadingCard label={text("در حال دریافت دیدگاه‌ها…", "Loading comments…")} />
      ) : rows.length === 0 ? (
        <AdminEmptyState
          icon={<MessageSquare className="mx-auto h-6 w-6 text-ink-soft" aria-hidden />}
          message={text("موردی در این بخش وجود ندارد.", "nothing here — the queue is clear")}
        />
      ) : (
        <ul className="space-y-3">
          {visibleRows.map((c) => (
            <li key={c.id}>
              <Surface variant="raised" className="overflow-hidden">
                <div className="flex flex-wrap items-center gap-2 border-b-2 border-line bg-surface-dim/50 px-4 py-2.5">
                  <Badge
                    variant={c.status === "published" ? "success" : "mustard"}
                    size="xs"
                    className="font-body"
                  >
                    {c.status === "published" ? text("منتشرشده", "published") : text("مخفی", "hidden")}
                  </Badge>
                  <Badge variant="muted" size="xs" className="font-body">
                    {c.contentType === "article" ? text("مقاله", "article") : text("دستور", "variation")}
                  </Badge>
                  <span className="truncate font-body text-xs font-bold">
                    {c.authorName}
                    <span dir="ltr" className="ms-1.5 font-mono text-[11px] font-normal text-ink-soft">{c.authorEmail}</span>
                  </span>
                  <time dir="ltr" dateTime={c.createdAt} className="ms-auto font-mono text-[10px] text-ink-soft">
                    {new Date(c.createdAt).toLocaleString("en-GB", { hour12: false })}
                  </time>
                </div>

                <div className="grid gap-3 px-4 py-3 md:grid-cols-[1fr_auto] md:items-center">
                  <div className="min-w-0">
                    <p className="whitespace-pre-wrap break-words text-sm leading-6">{c.text}</p>
                    <p className="mt-1.5 truncate font-body text-xs text-ink-soft">
                      {text("روی:", "on:")} {isFa ? c.contentTitleFa ?? c.contentTitleEn ?? c.contentId : c.contentTitleEn ?? c.contentTitleFa ?? c.contentId}
                    </p>
                  </div>

                  <div className="flex shrink-0 gap-2">
                    {c.status === "hidden" ? (
                      <Button
                        type="button"
                        variant="success"
                        size="sm"
                        disabled={busy === c.id}
                        onClick={() => flip(c, "published")}
                        className="gap-1.5 font-body text-xs font-bold"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden /> {text("تأیید", "Approve")}
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="mustard"
                        size="sm"
                        disabled={busy === c.id}
                        onClick={() => flip(c, "hidden")}
                        className="gap-1.5 font-body text-xs font-bold"
                      >
                        <EyeOff className="h-3.5 w-3.5" aria-hidden /> {text("مخفی‌سازی", "Hide")}
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busy === c.id}
                      onClick={() => setPendingDelete(c)}
                      className="gap-1.5 border-brand-deep font-body text-xs font-bold text-brand-deep hover:bg-brand-deep hover:text-surface"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden /> {text("حذف", "Delete")}
                    </Button>
                  </div>
                </div>
              </Surface>
            </li>
          ))}
        </ul>
      )}

      <AdminListPagination page={safePage} pageSize={pageSize} total={rows.length} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} />

      {/* delete confirm modal */}
      <AlertDialog open={pendingDelete !== null} onOpenChange={(o) => !o && setPendingDelete(null)}>
        <AlertDialogContent className="surface-raised" dir={dir}>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display text-base font-bold">
              {text("حذف این دیدگاه؟", "Delete this comment?")}
            </AlertDialogTitle>
            <AlertDialogDescription className="whitespace-pre-wrap break-words">
              {pendingDelete?.text}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{text("انصراف", "Cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={doDelete}
              className="bg-brand text-surface hover:bg-brand-deep"
            >
              {text("حذف دائمی", "Delete permanently")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
