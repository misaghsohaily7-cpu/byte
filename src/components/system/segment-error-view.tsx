"use client";

import { useEffect } from "react";
import Link from "next/link";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useOptionalLanguage } from "@/context/language-context";
import { extractClientError, reportClientError } from "@/lib/client-error-report";
import { cn } from "@/lib/utils";

export interface SegmentErrorAction {
  href: string;
  labelFa: string;
  labelEn: string;
  variant?: "outline" | "ghost" | "mustard" | "ink";
}

export type SegmentErrorSurface =
  | "site"
  | "cook"
  | "admin"
  | "partner"
  | "creator"
  | "editor";

export type SegmentErrorVariant = "site" | "cook" | "panel" | "standalone-panel";

export interface SegmentErrorViewProps {
  error: unknown;
  retry: () => void;
  surface: SegmentErrorSurface;
  badgeFa: string;
  badgeEn: string;
  titleFa: string;
  titleEn: string;
  descriptionFa: string;
  descriptionEn: string;
  actions?: SegmentErrorAction[];
  variant?: SegmentErrorVariant;
}

const WRAPPER_CLASSES: Record<SegmentErrorVariant, string> = {
  site: "flex min-h-[55vh] flex-1 items-center justify-center bg-cream px-4 py-12",
  cook: "flex min-h-screen flex-1 items-center justify-center bg-cream px-4 py-10",
  panel: "flex min-h-[60vh] w-full flex-1 items-center justify-center px-4 py-10",
  "standalone-panel":
    "flex min-h-screen w-full flex-1 items-center justify-center bg-cream px-4 py-10 text-ink",
};

/**
 * Shared bilingual error boundary view for BYTE route segments.
 *
 * Uses `useOptionalLanguage()` so it never throws even if rendered outside
 * `<LanguageProvider>` (falling back cleanly to Persian RTL), and reports
 * structured error metadata inside `useEffect` without leaking raw error
 * messages into the UI.
 */
export function SegmentErrorView({
  error,
  retry,
  surface,
  badgeFa,
  badgeEn,
  titleFa,
  titleEn,
  descriptionFa,
  descriptionEn,
  actions = [],
  variant = "site",
}: SegmentErrorViewProps) {
  const langCtx = useOptionalLanguage();
  const isFa = langCtx ? langCtx.isFa : true;
  const dir = langCtx ? langCtx.dir : "rtl";
  const { digest } = extractClientError(error);

  useEffect(() => {
    reportClientError(error, { surface });
  }, [error, surface]);

  const forceLight = variant === "panel" || variant === "standalone-panel";

  return (
    <div
      data-slot="segment-error-view"
      data-surface={surface}
      data-theme={forceLight ? "light" : undefined}
      className={cn(WRAPPER_CLASSES[variant])}
      dir={dir}
    >
      <Card
        role="alert"
        aria-live="assertive"
        className="w-full max-w-2xl gap-0 border-2 border-border border-s-4 border-s-brand bg-surface p-6 shadow-hard-lg sm:p-8"
      >
        {variant === "site" && (
          <div className="mb-4 flex justify-start">
            <PixelCrumb size={84} variant="asleep" />
          </div>
        )}

        <div>
          <Badge variant="mustard" size="sm" dir="ltr">
            BYTE · {isFa ? badgeFa : badgeEn}
          </Badge>
        </div>

        <h1 className="mt-4 font-display text-2xl font-extrabold text-foreground">
          {isFa ? titleFa : titleEn}
        </h1>

        <p className="mt-3 max-w-[60ch] text-sm leading-7 text-ink-soft">
          {isFa ? descriptionFa : descriptionEn}
        </p>

        {digest && (
          <p
            dir="ltr"
            className={cn(
              "mt-3 font-mono text-[11px] text-ink-soft",
              isFa ? "text-right" : "text-left",
            )}
          >
            REF · {digest}
          </p>
        )}

        <div className="mt-6 flex flex-wrap gap-3">
          <Button type="button" onClick={retry}>
            {isFa ? "تلاش دوباره" : "Try again"}
          </Button>
          {actions.map((action) => (
            <Button key={action.href} asChild variant={action.variant ?? "outline"}>
              <Link href={action.href}>{isFa ? action.labelFa : action.labelEn}</Link>
            </Button>
          ))}
        </div>
      </Card>
    </div>
  );
}
