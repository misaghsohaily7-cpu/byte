"use client";

import { useState } from "react";
import Link from "next/link";
import { Eye, LoaderCircle, Pencil, Send, Trash2 } from "lucide-react";

import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { CreatorStatusBadge } from "@/components/admin/creator-status-badge";
import { creatorRecipeStatus } from "@/lib/influencer-access";
import { AdminListPagination, sliceAdminPage } from "@/components/admin/admin-list-pagination";
import { AdminPageHeader } from "@/components/admin/admin-ui";
import { Button } from "@/components/ui/button";
import { Surface } from "@/components/ui/surface";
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

export type CreatorRecipeRow = {
  id: string;
  slug: string;
  titleFa: string;
  titleEn: string;
  image: string;
  published: boolean;
  approvalStatus: string;
  updatedAt: string;
};

export function CreatorRecipesClient({ initial }: { initial: CreatorRecipeRow[] }) {
  const { toast } = useToast();
  const [items, setItems] = useState(initial);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CreatorRecipeRow | null>(null);
  const safePage = Math.min(page, Math.max(1, Math.ceil(items.length / pageSize)));

  async function submitForApproval(r: CreatorRecipeRow) {
    if (busyId) return;
    setBusyId(r.id);
    try {
      const res = await fetch(`/api/admin/creator/recipes/${r.id}/submit`, { method: "POST" });
      if (!res.ok) throw new Error(String(res.status));
      setItems((prev) =>
        prev.map((x) => (x.id === r.id ? { ...x, approvalStatus: "pending" } : x)),
      );
      toast({ title: "Sent for approval", description: "An admin will review your recipe soon." });
    } catch {
      toast({ title: "Could not submit", description: "Please try again.", variant: "destructive" });
    } finally {
      setBusyId(null);
    }
  }

  async function doDelete() {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setBusyId(target.id);
    try {
      const res = await fetch(`/api/admin/recipes/${target.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error(String(res.status));
      setItems((prev) => prev.filter((x) => x.id !== target.id));
      toast({ title: "Recipe deleted" });
      setDeleteTarget(null);
    } catch {
      toast({ title: "Delete failed", variant: "destructive" });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4" dir="ltr">
      <AdminPageHeader
        kicker="CREATOR.RECIPES"
        title="My recipes"
        subtitle={`${String(items.length).padStart(2, "0")} recipe${items.length === 1 ? "" : "s"} · only you and the BYTE team see these`}
        actions={
          <Button asChild variant="default">
            <Link href="/admin/creator/recipes/new">+ New recipe</Link>
          </Button>
        }
      />

      {items.length === 0 ? (
        <Surface variant="dashed" className="p-8 text-center">
          <p className="font-mono text-sm text-ink-soft">No recipes yet. Create your first one!</p>
        </Surface>
      ) : (
        <>
        <AdminListPagination page={safePage} pageSize={pageSize} total={items.length} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} />
        <ul className="space-y-3">
          {sliceAdminPage(items, safePage, pageSize).map((r) => {
            const status = creatorRecipeStatus(r);
            const canSubmit = status === "draft" || status === "rejected";
            return (
              <Surface key={r.id} variant="raised" asChild className="flex flex-wrap items-center gap-3 p-3">
              <li>
                {r.image ? (
                  <img
                    src={r.image}
                    alt=""
                    width={56}
                    height={56}
                    loading="lazy"
                    decoding="async"
                    className="h-14 w-14 shrink-0 rounded-base border-2 border-border object-cover"
                  />
                ) : (
                  <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-base border-2 border-line bg-surface-dim font-mono text-[9px] text-ink-soft">
                    no img
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p dir="rtl" className="truncate text-sm font-semibold">
                    {r.titleFa || r.titleEn || r.slug}
                  </p>
                  <p className="mt-0.5 font-mono text-[10px] text-ink-soft" data-number-locale="latin">
                    updated {r.updatedAt.slice(0, 10)}
                  </p>
                </div>
                <CreatorStatusBadge recipe={r} className="self-center" />
                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                  <Button asChild size="sm" variant="outline">
                    <Link href={`/admin/recipes/${r.id}/edit`} aria-label={`Edit ${r.titleEn}`}>
                      <Pencil className="h-3.5 w-3.5" aria-hidden /> Edit
                    </Link>
                  </Button>
                  {!r.published && (
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/preview/recipes/${r.slug}`} target="_blank" aria-label={`Preview ${r.titleEn}`}>
                        <Eye className="h-3.5 w-3.5" aria-hidden /> Preview
                      </Link>
                    </Button>
                  )}
                  {canSubmit && (
                    <Button
                      type="button"
                      size="sm"
                      variant="mustard"
                      disabled={busyId === r.id}
                      onClick={() => void submitForApproval(r)}
                    >
                      {busyId === r.id ? (
                        <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden />
                      ) : (
                        <Send className="h-3.5 w-3.5" aria-hidden />
                      )}
                      Submit
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="destructive"
                    disabled={busyId === r.id}
                    onClick={() => setDeleteTarget(r)}
                    aria-label={`Delete ${r.titleEn}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden />
                  </Button>
                </div>
              </li>
              </Surface>
            );
          })}
        </ul>
        <AdminListPagination page={safePage} pageSize={pageSize} total={items.length} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} />
        </>
      )}

      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent className="max-w-sm surface-raised" dir="ltr">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-mono text-sm font-bold uppercase tracking-widest">
              Delete this recipe?
            </AlertDialogTitle>
            <AlertDialogDescription className="font-mono text-xs leading-relaxed text-ink-soft">
              <strong className="text-ink">{deleteTarget?.titleFa || deleteTarget?.titleEn}</strong>{" "}
              will be permanently removed. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="surface-raised-sm font-mono text-xs uppercase">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void doDelete();
              }}
              disabled={busyId !== null}
              className={cn(
                "border-2 border-border bg-brand font-mono text-xs uppercase text-surface shadow-hard-sm",
                busyId !== null && "opacity-50",
              )}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
