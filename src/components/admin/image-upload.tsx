"use client";

/**
 * ImageUpload (B6) — dependency-free primary-image picker for the admin
 * editors. Native <input type="file"> + FormData + fetch("/api/admin/upload").
 *
 * - value: current image URL (string). Stays a plain string so form state
 *   and the existing save payloads never change shape.
 * - onChange: called with "/uploads/<name>" after a successful upload, and
 *   with "" when the image is removed.
 *
 * Validation lives server-side (MIME + extension + ≤5MB); client errors
 * surface as a destructive toast with a clear message.
 */
import { useRef, useState } from "react";
import { Loader2, Upload, X } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const ACCEPTED = ["image/jpeg", "image/png", "image/webp"];
const MAX_SIZE = 5 * 1024 * 1024;

export function ImageUpload({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (url: string) => void;
  label: string;
}) {
  const { toast } = useToast();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow re-selecting the same file
    if (!file) return;

    if (!ACCEPTED.includes(file.type)) {
      toast({
        title: "Unsupported file",
        description: "Only JPEG, PNG or WebP images are allowed.",
        variant: "destructive",
      });
      return;
    }
    if (file.size > MAX_SIZE) {
      toast({
        title: "File too large",
        description: "Images must be 5 MB or smaller.",
        variant: "destructive",
      });
      return;
    }

    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        throw new Error(data.error ?? String(res.status));
      }
      onChange(data.url);
      toast({ title: "Image uploaded", description: data.url });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "unknown";
      toast({
        title: "Upload failed",
        description:
          msg === "forbidden"
            ? "Panel role required."
            : msg === "too_large"
              ? "Images must be 5 MB or smaller."
              : msg === "invalid_type" || msg === "invalid_extension"
                ? "Only JPEG, PNG or WebP are allowed."
                : "Could not upload — try again.",
        variant: "destructive",
      });
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          {label}
        </span>
        {value && (
          <button
            type="button"
            onClick={() => onChange("")}
            aria-label="Remove image"
            className="flex items-center gap-1 border border-line px-2 py-1 font-mono text-[9px] font-bold uppercase tracking-widest text-brand hover:border-brand"
          >
            <X className="h-3 w-3" aria-hidden /> Remove
          </button>
        )}
      </div>

      {value ? (
        <div className="flex items-center gap-3">
          <img
            src={value}
            alt={`${label} preview`}
            className="h-40 max-w-[160px] border-2 border-ink bg-cream object-cover shadow-hard-sm"
          />
          <code dir="ltr" className="min-w-0 flex-1 truncate border-2 border-dashed border-ink bg-cream px-2 py-1 font-mono text-[10px] text-ink-soft">
            {value}
          </code>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          className="flex min-h-[40px] w-full items-center justify-center gap-2 border-2 border-dashed border-ink bg-surface px-3 py-2 font-mono text-[11px] font-bold uppercase tracking-widest text-ink-soft shadow-hard-sm transition-colors hover:bg-surface-dim disabled:opacity-60"
        >
          {uploading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin text-brand" aria-hidden /> Uploading…
            </>
          ) : (
            <>
              <Upload className="h-4 w-4" aria-hidden /> Choose image
            </>
          )}
        </button>
      )}

      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED.join(",")}
        onChange={onFile}
        className="hidden"
        aria-label={`Upload ${label}`}
      />
    </div>
  );
}
