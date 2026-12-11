"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LoaderCircle, Upload, X } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";

export type MediaRow = {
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
 * Shared media-grid hook/state for both the library page and the picker.
 */
export function useMediaGrid(page: number, enabled = true) {
  const [items, setItems] = useState<MediaRow[]>([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [loadedPage, setLoadedPage] = useState<number | null>(null);

  const fetchMediaPage = useCallback(async (signal?: AbortSignal) => {
    const res = await fetch(`/api/admin/media?page=${page}`, { signal });
    return (await res.json()) as { items?: MediaRow[]; total?: number; pages?: number };
  }, [page]);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    void fetchMediaPage(controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setItems(data.items ?? []);
        setTotal(data.total ?? 0);
        setPages(data.pages ?? 1);
      })
      .catch(() => {
        /* aborted or transient network error */
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadedPage(page);
      });
    return () => { controller.abort(); };
  }, [enabled, fetchMediaPage, page]);

  const reload = useCallback(async () => {
    setLoadedPage(null);
    try {
      const data = await fetchMediaPage();
      setItems(data.items ?? []);
      setTotal(data.total ?? 0);
      setPages(data.pages ?? 1);
    } finally {
      setLoadedPage(page);
    }
  }, [fetchMediaPage, page]);

  const loading = enabled && loadedPage !== page;

  return { items, total, pages, loading, reload };
}

/**
 * MediaPicker (R4c-1) — modal grid + inline upload; onPick(url) hands the
 * chosen asset URL to the calling editor field. Reused by the recipes /
 * articles / products editors (URL inputs stay available alongside).
 */
export function MediaPicker({
  open,
  onClose,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  onPick: (url: string, altFa?: string | null, altEn?: string | null) => void;
}) {
  const { toast } = useToast();
  const [page, setPage] = useState(1);
  const { items, pages, loading, reload } = useMediaGrid(page, open);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  async function upload(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploading(true);
    let firstUrl: string | null = null;
    for (const file of Array.from(files)) {
      const fd = new FormData();
      fd.set("file", file);
      const res = await fetch("/api/admin/media", { method: "POST", body: fd });
      if (res.status === 201) {
        const row = (await res.json()) as MediaRow;
        firstUrl = firstUrl ?? row.url;
      }
    }
    setUploading(false);
    if (fileRef.current) fileRef.current.value = "";
    if (firstUrl) {
      toast({ title: "Uploaded" });
      await reload();
    } else {
      toast({ title: "Upload failed", description: "images only, max 5MB", variant: "destructive" });
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 p-4" role="dialog" aria-modal="true" aria-label="Media picker">
      <div className="flex max-h-[85vh] w-full max-w-3xl flex-col rounded-base surface-raised-xl" dir="ltr" data-number-locale="latin">
        <div className="flex items-center justify-between border-b-2 border-border px-4 py-3">
          <p className="font-mono text-xs font-bold uppercase tracking-widest">Media library — pick an image</p>
          <div className="flex items-center gap-2">
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" aria-label="upload" onChange={(e) => void upload(e.target.files)} />
            <Button variant="outline" size="xs" onClick={() => fileRef.current?.click()} disabled={uploading} className="gap-1 font-mono text-[10px] uppercase">
              {uploading ? <LoaderCircle className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3" />} upload
            </Button>
            <Button type="button" variant="outline" size="icon-xs" onClick={onClose} aria-label="close picker">
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-4">
          {items.length === 0 && !loading ? (
            <p className="py-8 text-center font-mono text-xs text-ink-soft">library is empty — upload an image first</p>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {items.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    onPick(m.url, m.altFa, m.altEn);
                    onClose();
                  }}
                  className="group pressable-sm overflow-hidden rounded-base border-2 border-border bg-secondary-background text-start shadow-hard-sm"
                >
                  <img src={m.url} alt={m.altEn ?? m.altFa ?? m.filename} className="h-24 w-full border-b-2 border-border object-cover" loading="lazy" decoding="async" />
                  <span className="block truncate px-1.5 py-1 font-mono text-[9px] text-ink-soft">{m.filename}</span>
                </button>
              ))}
            </div>
          )}
          {loading && <div className="flex justify-center p-4"><LoaderCircle className="h-4 w-4 animate-spin text-ink-soft" aria-hidden /></div>}
        </div>
        {pages > 1 && (
          <div className="flex items-center justify-center gap-2 border-t-2 border-line p-2">
            <Button variant="outline" size="xs" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="font-mono text-[10px] uppercase">←</Button>
            <span className="font-mono text-[10px] text-ink-soft">{page}/{pages}</span>
            <Button variant="outline" size="xs" disabled={page >= pages} onClick={() => setPage((p) => p + 1)} className="font-mono text-[10px] uppercase">→</Button>
          </div>
        )}
      </div>
    </div>
  );
}

/** Small helper button used next to URL inputs in editors. */
export function PickMediaButton({ onPick, label = "pick from library" }: { onPick: (url: string, altFa?: string | null, altEn?: string | null) => void; label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="xs"
        onClick={() => setOpen(true)}
        className="mt-1 gap-1.5 font-mono text-[10px] uppercase tracking-wider"
      >
        <Upload className="h-3 w-3" aria-hidden /> {label}
      </Button>
      <MediaPicker open={open} onClose={() => setOpen(false)} onPick={onPick} />
    </>
  );
}
