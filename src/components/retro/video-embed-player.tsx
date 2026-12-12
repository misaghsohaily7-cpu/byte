"use client";

import { useState } from "react";
import { ExternalLink, Play, Video } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { parseVideoEmbed, VIDEO_PLATFORM_LABELS } from "@/lib/video-embeds";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Surface } from "@/components/ui/surface";
import { cn } from "@/lib/utils";

/**
 * Responsive, CSP-safe embed player for YouTube, Instagram Reels/Posts, and Aparat.
 * Uses a fast poster/launch facade when a preview thumbnail exists, or renders the
 * responsive embed directly when requested.
 */
export function VideoEmbedPlayer({
  url,
  title,
  poster,
  autoLoad = false,
  className,
}: {
  url: string;
  title: string;
  poster?: string;
  autoLoad?: boolean;
  className?: string;
}) {
  const { isFa } = useLanguage();
  const parsed = parseVideoEmbed(url);
  const previewSrc = poster?.trim() || parsed?.thumbnailUrl || "";
  const [loaded, setLoaded] = useState(autoLoad || !previewSrc);

  if (!parsed) {
    if (!/^https?:\/\//i.test(url)) return null;
    return (
      <Surface variant="raised" className={cn("flex items-center justify-between gap-3 p-4", className)}>
        <div className="flex items-center gap-2 text-sm font-bold text-ink">
          <Video className="size-4 text-brand-deep" aria-hidden />
          <span>{title}</span>
        </div>
        <Button asChild size="sm" variant="mustard">
          <a href={url} target="_blank" rel="noopener noreferrer" className="gap-1.5 text-xs font-bold">
            <span>{isFa ? "مشاهدهٔ ویدیو" : "Watch video"}</span>
            <ExternalLink className="size-3.5" aria-hidden />
          </a>
        </Button>
      </Surface>
    );
  }

  const platformLabel = isFa
    ? VIDEO_PLATFORM_LABELS[parsed.platform].fa
    : VIDEO_PLATFORM_LABELS[parsed.platform].en;
  const isPortrait = parsed.aspect === "9/16";
  const isDirect = parsed.platform === "direct";

  return (
    <div className={cn("overflow-hidden rounded-base border-2 border-border bg-ink shadow-hard-md", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-border bg-surface px-3.5 py-2">
        <div className="flex items-center gap-2">
          <Badge variant="mustard" size="sm" className="gap-1 font-bold">
            <Play className="size-3 fill-current" aria-hidden />
            {platformLabel}
          </Badge>
          <span className="line-clamp-1 font-body text-xs font-bold text-ink">
            {title}
          </span>
        </div>
        <a
          href={parsed.watchUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-body text-[11px] font-bold text-brand-deep hover:underline"
        >
          <span>{isDirect ? (isFa ? "لینک مستقیم" : "Direct link") : isFa ? `مشاهده در ${platformLabel}` : `Open on ${platformLabel}`}</span>
          <ExternalLink className="size-3" aria-hidden />
        </a>
      </div>

      <div className="flex w-full items-center justify-center bg-ink">
        <div
          className={cn(
            "relative w-full overflow-hidden",
            isPortrait ? "mx-auto max-w-[360px] aspect-[9/16]" : "aspect-video",
          )}
        >
          {isDirect ? (
            <video
              controls
              playsInline
              preload="metadata"
              poster={previewSrc || undefined}
              className="h-full w-full bg-ink object-contain"
            >
              <source src={parsed.embedUrl} />
            </video>
          ) : loaded ? (
            <iframe
              src={parsed.embedUrl}
              title={title}
              className="h-full w-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              loading="lazy"
              referrerPolicy="strict-origin-when-cross-origin"
            />
          ) : (
            <button
              type="button"
              onClick={() => setLoaded(true)}
              aria-label={isFa ? `پخش ویدیو: ${title}` : `Play video: ${title}`}
              className="group relative flex h-full w-full cursor-pointer items-center justify-center overflow-hidden bg-ink"
            >
              {previewSrc && (
                <img
                  src={previewSrc}
                  alt={title}
                  className="h-full w-full object-cover opacity-85 transition-transform duration-500 group-hover:scale-105"
                />
              )}
              <span className="relative z-10 inline-flex items-center gap-2 rounded-base border-2 border-border bg-mustard px-4 py-2.5 font-body text-xs font-bold text-ink-on-accent shadow-hard-md transition-transform group-hover:scale-105 sm:text-sm">
                <Play className="size-4 fill-current" aria-hidden />
                <span>{isFa ? `پخش از ${platformLabel}` : `Play ${platformLabel} video`}</span>
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
