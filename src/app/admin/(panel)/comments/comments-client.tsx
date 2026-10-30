"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, LoaderCircle, MessageSquare, Trash2, EyeOff } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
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
import { cn } from "@/lib/utils";
import { AdminListPagination, sliceAdminPage } from "@/components/admin/admin-list-pagination";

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

const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "ALL" },
  { key: "published", label: "PUBLISHED" },
  { key: "hidden", label: "HIDDEN" },
];

export function CommentsClient() {
  const { toast } = useToast();
  const [rows, setRows] = useState<CommentRow[]>([]);
  const [counts, setCounts] = useState<Counts>({ all: 0, published: 0, hidden: 0 });
  const [filter, setFilter] = useState<Filter>("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<CommentRow | null>(null);

  const load = useCallback(async (f: Filter) => {
    try {
      const res = await fetch(`/api/admin/comments?status=${f}`, { cache: "no-store" });
      const data = (await res.json()) as { rows?: CommentRow[]; counts?: Counts };
      setRows(data.rows ?? []);
      if (data.counts) setCounts(data.counts);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(filter);
  }, [filter, load]);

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
        toast({ title: status === "published" ? "Comment approved" : "Comment hidden" });
        await load(filter);
        window.dispatchEvent(new Event("byte:comments-updated"));
      } else {
        toast({ title: "Update failed", variant: "destructive" });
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
        toast({ title: "Comment deleted" });
        setPendingDelete(null);
        await load(filter);
        window.dispatchEvent(new Event("byte:comments-updated"));
      } else {
        toast({ title: "Delete failed", variant: "destructive" });
      }
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold tracking-tight">
            <MessageSquare className="h-5 w-5" aria-hidden />
            Comments
          </h1>
          <p className="mt-1 font-mono text-[11px] uppercase tracking-wider text-ink/60">
            moderation queue · readers land HIDDEN · staff publish instantly
          </p>
        </div>
        <p className="font-mono text-[11px] text-ink/60">
          {counts.published} live · {counts.hidden} pending
        </p>
      </div>

      {/* filter tabs */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Status filter">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            role="tab"
            aria-selected={filter === f.key}
            onClick={() => { setPage(1); setFilter(f.key); }}
            className={cn(
              "pressable-sm border-2 px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wider",
              filter === f.key
                ? "border-ink bg-ink text-cream"
                : "border-ink/30 bg-cream text-ink hover:border-ink",
            )}
          >
            {f.label}
            <span className="ms-2 opacity-70">
              {f.key === "all" ? counts.all : f.key === "published" ? counts.published : counts.hidden}
            </span>
          </button>
        ))}
      </div>

      <AdminListPagination page={safePage} pageSize={pageSize} total={rows.length} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} />

      {/* list */}
      {loading ? (
        <p className="flex items-center gap-2 py-10 font-mono text-xs text-ink/60">
          <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> Loading…
        </p>
      ) : rows.length === 0 ? (
        <p className="border-2 border-dashed border-ink/30 p-8 text-center font-mono text-xs text-ink/60">
          nothing here — the queue is clear
        </p>
      ) : (
        <ul className="space-y-3">
          {visibleRows.map((c) => (
            <li key={c.id} className="border-2 border-ink bg-cream shadow-hard">
              <div className="flex flex-wrap items-center gap-2 border-b-2 border-ink/15 px-4 py-2.5">
                <span
                  className={cn(
                    "px-1.5 py-px font-mono text-[9px] font-bold uppercase tracking-wider",
                    c.status === "published" ? "bg-leaf/20 text-leaf-deep" : "bg-mustard/40 text-ink",
                  )}
                >
                  {c.status}
                </span>
                <span className="px-1.5 py-px font-mono text-[9px] font-bold uppercase tracking-wider text-ink/60 ring-1 ring-ink/20">
                  {c.contentType}
                </span>
                <span className="truncate font-mono text-[11px] font-bold">
                  {c.authorName}
                  <span className="ms-1.5 font-normal text-ink/50">{c.authorEmail}</span>
                </span>
                <time dateTime={c.createdAt} className="ms-auto font-mono text-[10px] text-ink/50">
                  {new Date(c.createdAt).toLocaleString("en-GB", { hour12: false })}
                </time>
              </div>

              <div className="grid gap-3 px-4 py-3 md:grid-cols-[1fr_auto] md:items-center">
                <div className="min-w-0">
                  <p className="whitespace-pre-wrap break-words text-sm leading-6">{c.text}</p>
                  <p className="mt-1.5 truncate font-mono text-[10px] text-ink/50">
                    on: {c.contentTitleFa ?? c.contentTitleEn ?? c.contentId}
                  </p>
                </div>

                <div className="flex shrink-0 gap-2">
                  {c.status === "hidden" ? (
                    <Button
                      type="button"
                      size="sm"
                      disabled={busy === c.id}
                      onClick={() => flip(c, "published")}
                      className="gap-1.5 rounded-none border-2 border-ink bg-leaf-deep text-cream hover:bg-leaf-deep"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden /> Approve
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      disabled={busy === c.id}
                      onClick={() => flip(c, "hidden")}
                      className="gap-1.5 rounded-none border-2 border-ink bg-mustard text-ink-on-accent hover:bg-mustard/80"
                    >
                      <EyeOff className="h-3.5 w-3.5" aria-hidden /> Hide
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    disabled={busy === c.id}
                    onClick={() => setPendingDelete(c)}
                    className="gap-1.5 rounded-none border-2 border-ink bg-cream text-brand hover:bg-brand-deep hover:text-cream"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden /> Delete
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      <AdminListPagination page={safePage} pageSize={pageSize} total={rows.length} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} />

      {/* delete confirm modal */}
      <AlertDialog open={pendingDelete !== null} onOpenChange={(o) => !o && setPendingDelete(null)}>
        <AlertDialogContent className="rounded-none border-2 border-ink">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-mono uppercase tracking-wide">
              Delete this comment?
            </AlertDialogTitle>
            <AlertDialogDescription className="whitespace-pre-wrap break-words">
              {pendingDelete?.text}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-none">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={doDelete}
              className="rounded-none bg-brand text-cream hover:bg-brand-deep"
            >
              Delete permanently
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
