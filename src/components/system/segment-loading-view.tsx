import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export type SegmentLoadingVariant = "site" | "cook" | "panel";

export interface SegmentLoadingViewProps {
  variant?: SegmentLoadingVariant;
  /** Render full-viewport cream canvas for segments without a persistent shell layout. */
  fullScreen?: boolean;
  className?: string;
}

const VARIANT_COPY: Record<
  SegmentLoadingVariant,
  { badge: string; titleFa: string; subFa: string; wrapperClass: string }
> = {
  site: {
    badge: "BYTE · LOADING",
    titleFa: "در حال آماده‌سازی صفحه…",
    subFa: "دستورها و تصاویر بایت تا لحظه‌ای دیگر آماده می‌شوند",
    wrapperClass: "flex min-h-[60vh] w-full flex-1 items-center justify-center bg-cream px-4 py-12 sm:px-6",
  },
  cook: {
    badge: "BYTE · COOK MODE",
    titleFa: "در حال آماده‌سازی حالت اجرا…",
    subFa: "مراحل پخت، تایمرها و مقیاس مواد در حال بارگذاری است",
    wrapperClass: "flex min-h-screen w-full items-center justify-center bg-cream px-4 py-10 sm:px-6",
  },
  panel: {
    badge: "BYTE · WORKSPACE",
    titleFa: "در حال بارگذاری پنل…",
    subFa: "اطلاعات و ابزارهای مدیریت تا لحظه‌ای دیگر نمایش داده می‌شوند",
    wrapperClass: "flex min-h-[60vh] w-full items-center justify-center px-4 py-10 md:px-6",
  },
};

/**
 * Branded Server Component loading screen for Next.js App Router `loading.tsx`
 * files across public, guided cook, and staff/partner panels.
 * Replaces multi-box gray skeletons with a clean spinning-Crumb status card.
 */
export function SegmentLoadingView({
  variant = "site",
  fullScreen = false,
  className,
}: SegmentLoadingViewProps) {
  const copy = VARIANT_COPY[variant];
  const isPanel = variant === "panel";

  return (
    <div
      data-slot="segment-loading-view"
      data-variant={variant}
      data-theme={isPanel ? "light" : undefined}
      role="status"
      aria-busy="true"
      aria-live="polite"
      className={cn(
        copy.wrapperClass,
        isPanel && fullScreen && "min-h-screen bg-cream",
        className,
      )}
    >
      <div className="w-full max-w-md rounded-base border-2 border-border border-s-4 border-s-brand bg-surface p-7 text-center shadow-hard-lg sm:p-9">
        <div className="relative mx-auto flex size-24 items-center justify-center rounded-full border-2 border-border bg-cream shadow-hard-sm">
          <span
            aria-hidden
            className="byte-orbit-spin-el pointer-events-none absolute -inset-1.5 rounded-full border-2 border-dashed border-mustard motion-reduce:animate-none"
          />
          <img
            src="/img/crumb-mascot-og.png"
            alt=""
            width={64}
            height={64}
            className="byte-crumb-spin-el size-16 object-contain motion-reduce:animate-none"
          />
        </div>

        <span
          dir="ltr"
          className="mt-5 inline-flex min-h-6 items-center rounded-base border-2 border-border bg-mustard px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-ink-on-accent"
        >
          {copy.badge}
        </span>

        <h2 className="mt-3 font-display text-lg font-extrabold text-ink sm:text-xl">
          {copy.titleFa}
        </h2>

        <p className="mx-auto mt-1.5 max-w-[38ch] font-body text-xs leading-6 text-ink-soft sm:text-sm">
          {copy.subFa}
        </p>

        <div className="mx-auto mt-5 w-48 space-y-2">
          <div className="h-2 w-full overflow-hidden rounded-full border border-border bg-surface-dim">
            <Skeleton className="byte-loader-sweep-el h-full w-2/5 rounded-full bg-brand motion-reduce:animate-none" />
          </div>
        </div>
      </div>
    </div>
  );
}
