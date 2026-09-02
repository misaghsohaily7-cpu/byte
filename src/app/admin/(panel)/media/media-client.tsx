"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy, LoaderCircle, Trash2, Upload, TriangleAlert } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  const [items, setItems] = useState<MediaRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [driver, setDriver] = useState("local");
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [editing, setEditing] = useState<MediaRow | null>(null);
  const [pendingDelete, setPendingDelete] = useState<MediaRow | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const load = useCallback(async (p: number) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/media?page=${p}`);
      const data = (await res.json()) as {
        items?: MediaRow[];
        total?: number;
        pages?: number;
        driver?: string;
      };
      setItems(data.items ?? []);
      setTotal(data.total ?? 0);
      setPages(data.pages ?? 1);
      if (data.driver) setDriver(data.driver);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(page);
  }, [page, load]);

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
      await load(page);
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
      await load(page);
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
      await load(page);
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
    <div className="space-y-4" dir="ltr">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-mono text-xl font-bold uppercase tracking-widest">Media</h1>
          <p className="font-mono text-[11px] uppercase tracking-wider text-ink-soft">
            {String(total).padStart(2, "0")} assets · driver: {driver}
          </p>
        </div>
        <div>
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            onChange={(e) => void upload(e.target.files)}
            className="hidden"
            aria-label="upload images"
          />
          <Button
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            className="flex min-h-[40px] items-center gap-2 border-2 border-ink bg-brand font-mono text-[11px] font-bold uppercase tracking-wider text-surface shadow-hard-sm hover:bg-brand-deep"
          >
            {uploading ? (
              <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />
            ) : (
              <Upload className="h-4 w-4" aria-hidden />
            )}
            Upload (jpg/png/webp ≤5MB)
          </Button>
        </div>
      </div>

      {/* PERMANENT EPHEMERAL WARNING — owner instruction, never remove */}
      <div role="alert" className="flex items-start gap-2 border-2 border-mustard bg-mustard/15 p-3">
        <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-crust" aria-hidden />
        <p dir="rtl" className="text-right text-sm font-semibold text-crust">
          آپلودهای فعلی موقتی هستند — قبل از لانش، استوریج دائمی وصل می‌شود
        </p>
      </div>

      {items.length === 0 && !loading ? (
        <div className="border-2 border-dashed border-line bg-surface p-10 text-center shadow-hard">
          <Upload className="mx-auto mb-2 h-6 w-6 text-ink-soft" aria-hidden />
          <p className="font-mono text-xs text-ink-soft">empty — upload the first image</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {items.map((m) => (
            <div key={m.id} className="border-2 border-ink bg-surface shadow-hard">
              { }
              <img
                src={m.url}
                alt={m.altEn ?? m.altFa ?? m.filename}
                className="h-36 w-full border-b-2 border-ink object-cover"
                loading="lazy"
              />
              <div className="space-y-1.5 p-2.5">
                <p className="truncate font-mono text-[10px] text-ink-soft" title={m.filename}>
                  {m.filename}
                </p>
                <p className="font-mono text-[9px] uppercase tracking-wider text-ink-soft">
                  {m.width ?? "?"}×{m.height ?? "?"} · {(m.size / 1024).toFixed(0)}KB
                </p>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => void copyUrl(m.url)}
                    aria-label={`copy url ${m.filename}`}
                    className="flex min-h-[28px] flex-1 items-center justify-center gap-1 border-2 border-ink bg-cream px-1.5 font-mono text-[9px] font-bold uppercase"
                  >
                    {copied === m.url ? (
                      <Check className="h-3 w-3 text-leaf-deep" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    {copied === m.url ? "copied" : "copy url"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditing({ ...m })}
                    aria-label={`edit alt ${m.filename}`}
                    className="min-h-[28px] border-2 border-ink bg-cream px-1.5 font-mono text-[9px] font-bold uppercase"
                  >
                    alt
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingDelete(m)}
                    aria-label={`delete ${m.filename}`}
                    className="min-h-[28px] border-2 border-brand-deep bg-cream px-1.5 text-brand-deep"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {loading && (
        <div className="flex justify-center p-2">
          <LoaderCircle className="h-4 w-4 animate-spin text-ink-soft" aria-hidden />
        </div>
      )}

      {pages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <Button
            variant="outline"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="min-h-[36px] border-2 border-ink bg-surface font-mono text-xs uppercase shadow-hard-sm"
          >
            ← prev
          </Button>
          <span className="font-mono text-xs text-ink-soft">
            {String(page).padStart(2, "0")} / {String(pages).padStart(2, "0")}
          </span>
          <Button
            variant="outline"
            disabled={page >= pages}
            onClick={() => setPage((p) => p + 1)}
            className="min-h-[36px] border-2 border-ink bg-surface font-mono text-xs uppercase shadow-hard-sm"
          >
            next →
          </Button>
        </div>
      )}

      {/* alt editor */}
      <AlertDialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <AlertDialogContent className="max-w-sm border-2 border-ink bg-surface shadow-hard" dir="ltr">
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
                    className="h-9 border-2 border-ink bg-cream text-right"
                  />
                </div>
                <div className="space-y-1">
                  <Label className={labelCls}>Alt (EN)</Label>
                  <Input
                    value={editing?.altEn ?? ""}
                    onChange={(e) => setEditing((x) => (x ? { ...x, altEn: e.target.value } : x))}
                    className="h-9 border-2 border-ink bg-cream font-mono"
                  />
                </div>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-2 border-ink bg-surface font-mono text-xs uppercase">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void saveAlt();
              }}
              className="border-2 border-ink bg-brand font-mono text-xs uppercase text-surface"
            >
              Save
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* delete confirm */}
      <AlertDialog open={!!pendingDelete} onOpenChange={(o) => !o && setPendingDelete(null)}>
        <AlertDialogContent className="max-w-sm border-2 border-ink bg-surface shadow-hard" dir="ltr">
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
            <AlertDialogCancel className="border-2 border-ink bg-surface font-mono text-xs uppercase shadow-hard-sm">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void doDelete();
              }}
              className="border-2 border-ink bg-brand font-mono text-xs uppercase text-surface"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
