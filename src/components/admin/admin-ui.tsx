"use client";

import * as React from "react";
import { LoaderCircle, RotateCw } from "lucide-react";

import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Surface } from "@/components/ui/surface";
import { useAdminLang } from "@/lib/admin/use-admin-lang";
import { cn } from "@/lib/utils";

/**
 * Shared Admin UI primitive layer built strictly on top of BYTE's `src/components/ui/*`
 * family (`Surface`, `Badge`, `Button`) so every control room surface shares one
 * frame geometry (`rounded-base`, `border-border`, `shadow-shadow`), contrast
 * behavior, and bilingual FA/EN support.
 */

export function AdminPageHeader({
  kicker,
  title,
  subtitle,
  actions,
  className,
}: {
  kicker?: string;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  const { dir, isFa } = useAdminLang();
  return (
    <header
      dir={dir}
      className={cn(
        "flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between",
        className,
      )}
    >
      <div className="min-w-0 space-y-1">
        {kicker && (
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-brand-deep" dir="ltr">
            {kicker}
          </p>
        )}
        <h1
          className={cn(
            "font-display text-2xl font-bold text-ink",
            isFa ? "tracking-normal" : "tracking-tight",
          )}
        >
          {title}
        </h1>
        {subtitle && (
          <div className={cn("text-ink-soft", isFa ? "font-body text-xs" : "font-mono text-[11px]")}>
            {subtitle}
          </div>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>
      )}
    </header>
  );
}

/** Client header wrapper for Server Components needing FA/EN title switching. */
export function AdminBilingualHeader({
  kicker,
  titleFa,
  titleEn,
  subtitleFa,
  subtitleEn,
  actions,
  className,
}: {
  kicker?: string;
  titleFa: string;
  titleEn: string;
  subtitleFa?: string;
  subtitleEn?: string;
  actions?: React.ReactNode;
  className?: string;
}) {
  const { text } = useAdminLang();
  return (
    <AdminPageHeader
      kicker={kicker}
      title={text(titleFa, titleEn)}
      subtitle={subtitleFa || subtitleEn ? text(subtitleFa ?? subtitleEn ?? "", subtitleEn ?? subtitleFa ?? "") : undefined}
      actions={actions}
      className={className}
    />
  );
}

export function AdminFilterBar({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const { dir } = useAdminLang();
  return (
    <Surface
      variant="flat"
      dir={dir}
      className={cn("flex flex-col gap-2 p-2.5 sm:flex-row sm:flex-wrap sm:items-center", className)}
    >
      {children}
    </Surface>
  );
}

export function AdminLocaleBadge({
  label,
  published,
}: {
  label: string;
  published: boolean;
}) {
  return (
    <Badge
      variant={published ? "success" : "muted"}
      size="xs"
      data-number-locale="latin"
    >
      {label} {published ? "●" : "○"}
    </Badge>
  );
}

export function AdminStatusBadge({
  variant = "neutral",
  size = "xs",
  children,
  className,
  ...props
}: BadgeProps) {
  return (
    <Badge
      variant={variant}
      size={size}
      data-number-locale="latin"
      className={className}
      {...props}
    >
      {children}
    </Badge>
  );
}

export function AdminEmptyState({
  icon,
  message,
  action,
  className,
}: {
  icon?: React.ReactNode;
  message: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  const { isFa } = useAdminLang();
  return (
    <Surface
      variant="dashed"
      className={cn("px-4 py-8 text-center", className)}
    >
      {icon && (
        <div className="mx-auto mb-2 flex justify-center text-ink-soft">
          {icon}
        </div>
      )}
      <p className={cn("text-ink-soft", isFa ? "font-body text-xs" : "font-mono text-xs")}>{message}</p>
      {action && <div className="mt-3 flex justify-center">{action}</div>}
    </Surface>
  );
}

export function AdminLoadingCard({
  label,
  className,
}: {
  label?: string;
  className?: string;
}) {
  const { text, isFa } = useAdminLang();
  return (
    <Surface
      variant="raised"
      role="status"
      aria-live="polite"
      className={cn(
        "flex items-center gap-3 p-4 text-xs text-ink-soft",
        isFa ? "font-body" : "font-mono",
        className,
      )}
    >
      <LoaderCircle className="size-4 shrink-0 animate-spin text-ink" aria-hidden />
      <span>{label ?? text("در حال بارگذاری…", "Loading…")}</span>
    </Surface>
  );
}

export function AdminErrorCard({
  message,
  onRetry,
  className,
}: {
  message: string;
  onRetry?: () => void;
  className?: string;
}) {
  const { text, isFa } = useAdminLang();
  return (
    <Surface
      variant="raised"
      role="alert"
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 border-brand-deep bg-brand/10 p-4",
        className,
      )}
    >
      <p className={cn("text-xs font-semibold text-brand-deep", isFa ? "font-body" : "font-mono")}>{message}</p>
      {onRetry && (
        <Button type="button" variant="outline" size="sm" onClick={onRetry}>
          <RotateCw className="size-3.5" aria-hidden />
          {text("تلاش مجدد", "Retry")}
        </Button>
      )}
    </Surface>
  );
}
