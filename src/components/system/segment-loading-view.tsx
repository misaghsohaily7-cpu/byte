import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export type SegmentLoadingVariant = "site" | "cook" | "panel";

export interface SegmentLoadingViewProps {
  variant?: SegmentLoadingVariant;
  /** Render full-viewport cream canvas for segments without a persistent shell layout. */
  fullScreen?: boolean;
  className?: string;
}

const MOTION_SAFE = "motion-reduce:animate-none";

/**
 * Lightweight Server Component loading skeleton for Next.js App Router
 * `loading.tsx` files across public, guided cook, and staff/partner panels.
 *
 * Language-neutral, RTL-safe (logical properties only), zero-JS overhead,
 * reserved heights to prevent layout shift, and obeys `prefers-reduced-motion`.
 */
export function SegmentLoadingView({
  variant = "site",
  fullScreen = false,
  className,
}: SegmentLoadingViewProps) {
  if (variant === "cook") {
    return (
      <div
        data-slot="segment-loading-view"
        data-variant="cook"
        role="status"
        aria-busy="true"
        aria-live="polite"
        className={cn("min-h-screen w-full bg-cream px-4 py-6 sm:px-6", className)}
      >
        <span className="sr-only">در حال بارگذاری حالت اجرا… / Loading cook mode…</span>
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
          {/* Top toolbar placeholder */}
          <div className="flex items-center justify-between gap-3 border-b-2 border-border pb-4">
            <Skeleton className={cn("h-10 w-28 bg-surface", MOTION_SAFE)} />
            <div className="flex items-center gap-2">
              <Skeleton className={cn("h-10 w-20 bg-surface", MOTION_SAFE)} />
              <Skeleton className={cn("size-10 bg-surface", MOTION_SAFE)} />
            </div>
          </div>

          {/* Step progress strip */}
          <div className="grid grid-cols-4 gap-2">
            {Array.from({ length: 4 }).map((_, idx) => (
              <Skeleton key={idx} className={cn("h-2.5 w-full bg-surface-dim", MOTION_SAFE)} />
            ))}
          </div>

          {/* Main guided step card */}
          <div className="rounded-base border-2 border-border bg-secondary-background p-6 shadow-shadow sm:p-8">
            <Skeleton className={cn("h-4 w-24 bg-surface-dim", MOTION_SAFE)} />
            <Skeleton className={cn("mt-4 h-8 w-3/4 bg-surface-dim", MOTION_SAFE)} />
            <div className="mt-5 space-y-3">
              <Skeleton className={cn("h-4 w-full bg-surface-dim", MOTION_SAFE)} />
              <Skeleton className={cn("h-4 w-11/12 bg-surface-dim", MOTION_SAFE)} />
              <Skeleton className={cn("h-4 w-4/5 bg-surface-dim", MOTION_SAFE)} />
            </div>
            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {Array.from({ length: 3 }).map((_, idx) => (
                <Skeleton key={idx} className={cn("h-14 w-full bg-surface-dim", MOTION_SAFE)} />
              ))}
            </div>
          </div>

          {/* Bottom step controls */}
          <div className="flex items-center justify-between gap-3">
            <Skeleton className={cn("h-11 w-28 bg-surface", MOTION_SAFE)} />
            <Skeleton className={cn("h-11 w-36 bg-surface", MOTION_SAFE)} />
          </div>
        </div>
      </div>
    );
  }

  if (variant === "panel") {
    return (
      <div
        data-slot="segment-loading-view"
        data-variant="panel"
        data-theme="light"
        role="status"
        aria-busy="true"
        aria-live="polite"
        className={cn(
          "w-full",
          fullScreen ? "min-h-screen bg-cream px-4 py-8 md:px-6" : "min-h-[60vh] p-4 md:p-6",
          className,
        )}
      >
        <span className="sr-only">در حال بارگذاری پنل… / Loading panel…</span>
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
          {/* Header row */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b-2 border-border pb-4">
            <div className="space-y-2">
              <Skeleton className={cn("h-3.5 w-28 bg-surface-dim", MOTION_SAFE)} />
              <Skeleton className={cn("h-7 w-56 bg-surface-dim", MOTION_SAFE)} />
            </div>
            <div className="flex items-center gap-2">
              <Skeleton className={cn("h-10 w-28 bg-surface", MOTION_SAFE)} />
              <Skeleton className={cn("h-10 w-28 bg-surface", MOTION_SAFE)} />
            </div>
          </div>

          {/* Metric cards strip */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div
                key={idx}
                className="rounded-base border-2 border-border bg-secondary-background p-4 shadow-shadow"
              >
                <Skeleton className={cn("h-3.5 w-20 bg-surface-dim", MOTION_SAFE)} />
                <Skeleton className={cn("mt-3 h-7 w-24 bg-surface-dim", MOTION_SAFE)} />
              </div>
            ))}
          </div>

          {/* Table / list frame */}
          <div className="rounded-base border-2 border-border bg-secondary-background p-5 shadow-shadow">
            <div className="mb-4 flex items-center justify-between gap-3">
              <Skeleton className={cn("h-5 w-40 bg-surface-dim", MOTION_SAFE)} />
              <Skeleton className={cn("h-9 w-44 bg-surface-dim", MOTION_SAFE)} />
            </div>
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-4 border-t border-border/30 pt-3"
                >
                  <Skeleton className={cn("h-4 w-2/5 bg-surface-dim", MOTION_SAFE)} />
                  <Skeleton className={cn("h-4 w-1/5 bg-surface-dim", MOTION_SAFE)} />
                  <Skeleton className={cn("h-7 w-20 bg-surface-dim", MOTION_SAFE)} />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      data-slot="segment-loading-view"
      data-variant="site"
      role="status"
      aria-busy="true"
      aria-live="polite"
      className={cn("min-h-[60vh] w-full flex-1 bg-cream px-4 py-8 sm:px-6 sm:py-10", className)}
    >
      <span className="sr-only">در حال بارگذاری صفحه… / Loading page…</span>
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-8">
        {/* Page header block */}
        <div className="space-y-3 border-b-2 border-border pb-6">
          <Skeleton className={cn("h-3.5 w-32 bg-surface-dim", MOTION_SAFE)} />
          <Skeleton className={cn("h-9 w-2/3 max-w-md bg-surface-dim", MOTION_SAFE)} />
          <Skeleton className={cn("h-4 w-full max-w-xl bg-surface-dim", MOTION_SAFE)} />
        </div>

        {/* Content cards grid */}
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="flex flex-col gap-3 rounded-base border-2 border-border bg-secondary-background p-4 shadow-shadow"
            >
              <Skeleton className={cn("aspect-[16/10] w-full bg-surface-dim", MOTION_SAFE)} />
              <Skeleton className={cn("h-3.5 w-24 bg-surface-dim", MOTION_SAFE)} />
              <Skeleton className={cn("h-6 w-4/5 bg-surface-dim", MOTION_SAFE)} />
              <Skeleton className={cn("h-4 w-full bg-surface-dim", MOTION_SAFE)} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
