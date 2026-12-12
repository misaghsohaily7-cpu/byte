"use client";

import { useRef, useState } from "react";
import { Loader2, Upload, Video, X } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import {
  ALLOWED_VIDEO_MIME,
  MAX_DIRECT_VIDEO_UPLOAD_SIZE,
} from "@/lib/upload/validate-video";
import { parseVideoEmbed, VIDEO_PLATFORM_LABELS } from "@/lib/video-embeds";
import { toPersianDigits } from "@/lib/design/numbers";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type PresignResponse =
  | {
      mode: "presigned";
      uploadUrl: string;
      publicUrl: string;
      headers: Record<string, string>;
      maxBytes: number;
    }
  | {
      mode: "direct";
      uploadEndpoint: string;
      maxBytes: number;
    };

function uploadWithProgress(params: {
  method: "PUT" | "POST";
  url: string;
  body: Document | XMLHttpRequestBodyInit;
  headers?: Record<string, string>;
  onProgress: (percent: number) => void;
}): Promise<{ status: number; responseText: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(params.method, params.url);
    if (params.headers) {
      for (const [k, v] of Object.entries(params.headers)) {
        xhr.setRequestHeader(k, v);
      }
    }
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        params.onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
      }
    };
    xhr.onload = () => {
      resolve({ status: xhr.status, responseText: xhr.responseText });
    };
    xhr.onerror = () => reject(new Error("network_error"));
    xhr.onabort = () => reject(new Error("aborted"));
    xhr.send(params.body);
  });
}

/**
 * Dual video URL + self-hosted video uploader for admin forms.
 * Negotiates Presigned S3/R2/Arvan PUT upload (up to 250 MB) automatically when
 * MEDIA_DRIVER=s3 is active, and falls back seamlessly to local /api/admin/upload/video (up to 50 MB).
 */
export function VideoUploadField({
  value,
  onChange,
  compact = false,
}: {
  value: string;
  onChange: (url: string) => void;
  compact?: boolean;
}) {
  const { toast } = useToast();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);

  const parsed = parseVideoEmbed(value);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!(ALLOWED_VIDEO_MIME as readonly string[]).includes(file.type)) {
      toast({
        title: "فرمت ویدیو پشتیبانی نمی‌شود",
        description: "فقط فایل‌های MP4، WebM یا MOV مجاز هستند.",
        variant: "destructive",
      });
      return;
    }
    if (file.size > MAX_DIRECT_VIDEO_UPLOAD_SIZE) {
      toast({
        title: "حجم فایل زیاد است",
        description: "حداکثر حجم مجاز برای آپلود ابری ۲۵۰ مگابایت است.",
        variant: "destructive",
      });
      return;
    }

    setUploading(true);
    setProgress(0);
    try {
      const presignRes = await fetch("/api/admin/upload/video/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: file.name,
          mimeType: file.type,
          size: file.size,
        }),
      });
      const presignData = (await presignRes.json().catch(() => ({}))) as
        | (PresignResponse & { error?: undefined })
        | { error?: string };

      if (!presignRes.ok || "error" in presignData && presignData.error) {
        const errCode = "error" in presignData && presignData.error ? presignData.error : String(presignRes.status);
        throw new Error(errCode);
      }

      if ((presignData as PresignResponse).mode === "presigned") {
        const cfg = presignData as Extract<PresignResponse, { mode: "presigned" }>;
        const putRes = await uploadWithProgress({
          method: "PUT",
          url: cfg.uploadUrl,
          body: file,
          headers: cfg.headers,
          onProgress: setProgress,
        });
        if (putRes.status < 200 || putRes.status >= 300) {
          throw new Error(`s3_put_${putRes.status}`);
        }
        onChange(cfg.publicUrl);
        toast({ title: "ویدیو مستقیم در فضای ابری آپلود شد", description: cfg.publicUrl });
      } else {
        const cfg = presignData as Extract<PresignResponse, { mode: "direct" }>;
        const fd = new FormData();
        fd.append("file", file);
        const postRes = await uploadWithProgress({
          method: "POST",
          url: cfg.uploadEndpoint,
          body: fd,
          onProgress: setProgress,
        });
        const payload = (() => {
          try {
            return JSON.parse(postRes.responseText) as { url?: string; error?: string };
          } catch {
            return {};
          }
        })();
        if (postRes.status < 200 || postRes.status >= 300 || !payload.url) {
          throw new Error(payload.error ?? String(postRes.status));
        }
        onChange(payload.url);
        toast({ title: "ویدیو آپلود شد", description: payload.url });
      }
    } catch (err) {
      const code = err instanceof Error ? err.message : "unknown";
      toast({
        title: "آپلود ویدیو ناموفق بود",
        description:
          code === "too_large"
            ? "در حالت ذخیره محلی سقف ۵۰ مگابایت و در حالت S3/آروان سقف ۲۵۰ مگابایت است."
            : code === "invalid_type" ||
                code === "invalid_extension" ||
                code === "magic_mismatch"
              ? "فایل معتبر MP4 / WebM / MOV انتخاب کنید."
              : "آپلود انجام نشد؛ تنظیمات CORS فضای ابری یا حجم فایل را بررسی کنید.",
        variant: "destructive",
      });
    } finally {
      setUploading(false);
      setProgress(null);
    }
  }

  return (
    <div className="space-y-2.5 rounded-base border border-line bg-surface-dim p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          <Video className="size-3.5 text-brand-deep" aria-hidden />
          VIDEO.URL / UPLOAD
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          {parsed && (
            <Badge variant="mustard" size="xs" className="font-bold">
              {VIDEO_PLATFORM_LABELS[parsed.platform].fa} · {VIDEO_PLATFORM_LABELS[parsed.platform].en}
            </Badge>
          )}
          {value && (
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => onChange("")}
              aria-label="Remove video"
              className="gap-1 border-brand-deep font-mono text-[9px] uppercase tracking-widest text-brand-deep hover:bg-brand-deep hover:text-surface"
            >
              <X className="size-3" aria-hidden /> Remove
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          type="text"
          dir="ltr"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="https://youtube.com/... | aparat.com/v/... | /uploads/..."
          className="flex-1 bg-cream font-mono text-xs"
        />
        <input
          ref={inputRef}
          type="file"
          accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
          onChange={onFile}
          className="sr-only"
          aria-label="Upload video file"
        />
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
          className="shrink-0 gap-1.5 bg-cream font-body text-xs font-bold"
        >
          {uploading ? (
            <Loader2 className="size-3.5 animate-spin" aria-hidden />
          ) : (
            <Upload className="size-3.5" aria-hidden />
          )}
          <span>
            {uploading
              ? `در حال آپلود${progress !== null ? ` (${toPersianDigits(String(progress))}٪)` : "..."}`
              : "آپلود MP4 / WebM"}
          </span>
        </Button>
      </div>

      {uploading && progress !== null && (
        <div className="space-y-1">
          <div className="h-2 w-full overflow-hidden rounded-full border border-border bg-cream">
            <div
              className="h-full bg-mustard transition-all duration-200"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      )}

      {!compact && parsed?.platform === "direct" && (
        <div className="overflow-hidden rounded-base border-2 border-border bg-ink">
          <video
            controls
            muted
            preload="metadata"
            src={parsed.embedUrl}
            className="max-h-48 w-full object-contain"
          />
        </div>
      )}

      <p className="font-body text-[11px] leading-relaxed text-ink-soft">
        لینک یوتیوب، اینستاگرام یا آپارات وارد کنید، یا فایل MP4 / WebM / MOV آپلود کنید (تا ۵۰ مگابایت محلی و تا ۲۵۰ مگابایت مستقیم با{" "}
        <code dir="ltr" className="font-mono text-[10px]">MEDIA_DRIVER=s3</code> در S3 / R2 / آروان).
      </p>
    </div>
  );
}
