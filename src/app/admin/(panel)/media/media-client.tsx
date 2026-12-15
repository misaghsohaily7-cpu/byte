"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy, LoaderCircle, Trash2, Upload, TriangleAlert } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { AdminEmptyState, AdminErrorCard, AdminLoadingCard, AdminPageHeader } from "@/components/admin/admin-ui";
import { AdminListPagination } from "@/components/admin/admin-list-pagination";
import { useAdminLang } from "@/lib/admin/use-admin-lang";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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

type MediaRow = {
  id: string;
  key: string;
  url: string;
  filename: string;
  mime: string;
  size: number;
  width: number | null;
  height: number | null;
  altFa: string | null;
  altEn: string | null;
  createdAt: string;
};

/**
 * MEDIA LIBRARY (R4c-1) — grid + upload (images only ≤5MB) + copy-URL +
 * alt fa/en editing. The EPHEMERAL banner is permanent by owner instruction:
 * «آپلودهای فعلی موقتی هستند — قبل از لانش، استوریج دائمی وصل می‌شود».
 */
export function MediaClient() {
  const { toast } = useToast();
  const { dir, isFa, text, num } = useAdminLang();
  const [items, setItems] = useState<MediaRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [driver, setDriver] = useState("local");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [editing, setEditing] = useState<MediaRow | null>(null);
  const [pendingDelete, setPendingDelete] = useState<MediaRow | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const safePage = Math.min(page, Math.max(1, Math.ceil(total / pageSize)));

  const load = useCallback(async (p: number, size: number) => {
    try {
      const res = await fetch(`/api/admin/media?page=${p}&pageSize=${size}`);
      if (!res.ok) throw new Error(`Failed to load media (${res.status})`);
      const data = (await res.json()) as {
        items?: MediaRow[];
        total?: number;
        driver?: string;
      };
      setLoadError(null);
      setItems(data.items ?? []);
      setTotal(data.total ?? 0);
      if (data.driver) setDriver(data.driver);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Failed to load media");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/admin/media?page=${page}&pageSize=${pageSize}`, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(`Failed to load media (${res.status})`);
        return (await res.json()) as {
          items?: MediaRow[];
          total?: number;
          driver?: string;
        };
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        setLoadError(null);
        setItems(data.items ?? []);
        setTotal(data.total ?? 0);
        if (data.driver) setDriver(data.driver);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setLoadError(err instanceof Error ? err.message : "Failed to load media");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => {
      controller.abort();
    };
  }, [page, pageSize]);

  function retryLoad() {
    setLoading(true);
    setLoadError(null);
    void load(page, pageSize);
  }

  async function upload(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploading(true);
    let ok = 0;
    let failed = 0;
    for (const file of Array.from(files)) {
      const fd = new FormData();
      fd.set("file", file);
      const res = await fetch("/api/admin/media", { method: "POST", body: fd });
      if (res.status === 201) ok += 1;
      else failed += 1;
    }
    setUploading(false);
    if (fileRef.current) fileRef.current.value = "";
    if (ok > 0) {
      toast({
        title: `${ok} فایل آپلود شد`,
        description: failed ? `${failed} فایل رد شد` : undefined,
      });
      await load(page, pageSize);
    } else {
      toast({
        title: "Upload failed",
        description: "images only (jpg/png/webp), max 5MB",
        variant: "destructive",
      });
    }
  }

  async function saveAlt() {
    if (!editing) return;
    const res = await fetch(`/api/admin/media/${editing.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ altFa: editing.altFa, altEn: editing.altEn }),
    });
    if (res.ok) {
      toast({ title: "Alt texts saved" });
      setEditing(null);
      await load(page, pageSize);
    } else {
      toast({ title: "Save failed", variant: "destructive" });
    }
  }

  async function doDelete() {
    if (!pendingDelete) return;
    const res = await fetch(`/api/admin/media/${pendingDelete.id}`, { method: "DELETE" });
    if (res.ok) {
      toast({ title: "Media deleted" });
      setPendingDelete(null);
      if (items.length === 1 && page > 1) setPage((current) => current - 1);
      else await load(page, pageSize);
    } else {
      toast({ title: "Delete failed", variant: "destructive" });
    }
  }

  async function copyUrl(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(url);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      toast({ title: "Copy failed", description: url, variant: "destructive" });
    }
  }

  const labelCls = "font-mono text-[10px] uppercase tracking-wider text-ink-soft";

  return (
    <div className="space-y-4" dir={dir} data-number-locale={isFa ? undefined : "latin"}>
      <AdminPageHeader
        title={text("کتابخانه رسانه", "Media")}
        subtitle={text(`${num(total)} فایل · درایور: ${driver}`, `${String(total).padStart(2, "0")} assets · driver: ${driver}`)}
        actions={
          <div>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              onChange={(e) => void upload(e.target.files)}
              className="hidden"
              aria-label={text("آپلود تصاویر", "upload images")}
            />
            <Button
              size="sm"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              className="gap-2 font-body text-xs font-bold"
            >
              {uploading ? (
                <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />
              ) : (
                <Upload className="h-4 w-4" aria-hidden />
              )}
              {text("آپلود تصویر (حداکثر ۵ مگابایت)", "Upload (jpg/png/webp ≤5MB)")}
            </Button>
          </div>
        }
      />

      {/* PERMANENT EPHEMERAL WARNING — owner instruction, never remove */}
      <Surface variant="flat" role="alert" className="flex items-start gap-2 border-mustard bg-mustard/15 p-3">
        <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-crust" aria-hidden />
        <p dir="rtl" className="text-right text-sm font-semibold text-crust">
          آپلودهای فعلی موقتی هستند — قبل از لانش، استوریج دائمی وصل می‌شود
        </p>
      </Surface>

      {loadError && <AdminErrorCard message={loadError} onRetry={retryLoad} />}

      <AdminListPagination page={safePage} pageSize={pageSize} total={total} onPageChange={(p) => { setLoading(true); setPage(p); }} onPageSizeChange={(size) => { setLoading(true); setPage(1); setPageSize(size); }} />

      {loading ? (
        <AdminLoadingCard label={text("در حال بارگذاری رسانه‌ها…", "Loading media…")} />
      ) : items.length === 0 ? (
        <AdminEmptyState
          icon={<Upload className="mx-auto h-6 w-6 text-ink-soft" aria-hidden />}
          message={text("کتابخانه خالی است — اولین تصویر را آپلود کنید.", "empty — upload the first image")}
        />
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {items.map((m) => (
            <Surface key={m.id} variant="raised" className="overflow-hidden">
              <img
                src={m.url}
                alt={m.altEn ?? m.altFa ?? m.filename}
                className="h-36 w-full border-b-2 border-border object-cover"
                loading="lazy"
                decoding="async"
              />
              <div className="space-y-1.5 p-2.5">
                <p className="truncate font-mono text-[10px] text-ink-soft" title={m.filename}>
                  {m.filename}
                </p>
                <p className="font-mono text-[9px] uppercase tracking-wider text-ink-soft">
                  {m.width ?? "?"}×{m.height ?? "?"} · {(m.size / 1024).toFixed(0)}KB
                </p>
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => void copyUrl(m.url)}
                    aria-label={`copy url ${m.filename}`}
                    className="flex-1 gap-1 font-mono text-[9px] uppercase"
                  >
                    {copied === m.url ? (
                      <Check className="h-3 w-3 text-leaf-deep" aria-hidden />
                    ) : (
                      <Copy className="h-3 w-3" aria-hidden />
                    )}
                    {copied === m.url ? "copied" : "copy url"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => setEditing({ ...m })}
                    aria-label={`edit alt ${m.filename}`}
                    className="font-mono text-[9px] uppercase"
                  >
                    alt
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-xs"
                    onClick={() => setPendingDelete(m)}
                    aria-label={`delete ${m.filename}`}
                    className="border-brand-deep text-brand-deep hover:bg-brand-deep hover:text-surface"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden />
                  </Button>
                </div>
              </div>
            </Surface>
          ))}
        </div>
      )}

      <AdminListPagination page={safePage} pageSize={pageSize} total={total} onPageChange={(p) => { setLoading(true); setPage(p); }} onPageSizeChange={(size) => { setLoading(true); setPage(1); setPageSize(size); }} />

      {/* alt editor */}
      <AlertDialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <AlertDialogContent className="max-w-sm surface-raised" dir="ltr">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-mono text-sm font-bold uppercase tracking-widest">
              Alt texts
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 font-mono text-xs">
                <div className="space-y-1">
                  <Label className={labelCls}>Alt (FA)</Label>
                  <Input
                    dir="rtl"
                    value={editing?.altFa ?? ""}
                    onChange={(e) => setEditing((x) => (x ? { ...x, altFa: e.target.value } : x))}
                    className="h-9 border-2 border-border bg-cream text-right"
                  />
                </div>
                <div className="space-y-1">
                  <Label className={labelCls}>Alt (EN)</Label>
                  <Input
                    value={editing?.altEn ?? ""}
                    onChange={(e) => setEditing((x) => (x ? { ...x, altEn: e.target.value } : x))}
                    className="h-9 border-2 border-border bg-cream font-mono"
                  />
                </div>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-2 border-border bg-surface font-mono text-xs uppercase">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void saveAlt();
              }}
              className="border-2 border-border bg-brand font-mono text-xs uppercase text-surface"
            >
              Save
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* delete confirm */}
      <AlertDialog open={!!pendingDelete} onOpenChange={(o) => !o && setPendingDelete(null)}>
        <AlertDialogContent className="max-w-sm surface-raised" dir="ltr">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-mono text-sm font-bold uppercase tracking-widest">
              Delete media?
            </AlertDialogTitle>
            <AlertDialogDescription className="font-mono text-xs leading-relaxed text-ink-soft">
              {pendingDelete?.filename} — file + row removed. Pages referencing this URL keep a
              broken img until re-edited (content is not auto-scanned — delete only unused assets).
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
              className="border-2 border-border bg-brand font-mono text-xs uppercase text-surface"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
