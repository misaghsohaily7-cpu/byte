"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, BookOpenText, ChefHat, ListVideo, Package } from "lucide-react";
import { ImageFrame } from "@/components/retro/image-frame";
import { Badge } from "@/components/ui/badge";
import { Surface } from "@/components/ui/surface";
import { toPersianDigits } from "@/lib/design/numbers";
import { resolveFoodImage } from "@/lib/fallback-food-image";
import type { PublicPlaylistSummary } from "@/lib/repositories/playlists";
import { getVerticalColor } from "@/lib/vertical-colors";
import { cn } from "@/lib/utils";

/** Frosted dark badge rendered at the bottom-start corner of card photography. */
export function ByteCardPhotoPill({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "pointer-events-none inline-flex items-center gap-1 rounded-base border border-panel-text/30 bg-panel-dark/95 px-2 py-0.5 font-body text-[11px] font-bold text-panel-text shadow-hard-xs",
        className,
      )}
    >
      {children}
    </span>
  );
}

export interface ByteCardIconHeader {
  icon: ReactNode;
  badges?: ReactNode;
  muted?: boolean;
}

export interface ByteCardProps {
  href?: string;
  ariaLabel?: string;
  verticalColor?: string;
  interactive?: boolean;
  disabled?: boolean;
  className?: string;
  /** Photo-forward 4:3 header (preferred for all content entities). */
  photoSrc?: string | null;
  photoAlt?: string;
  mediaFallback?: ReactNode;
  topStartBadges?: ReactNode;
  topEndBadge?: ReactNode;
  bottomStartPill?: ReactNode;
  topEndAction?: ReactNode;
  /** Framed icon header (for utility/calculator cards). */
  iconHeader?: ByteCardIconHeader;
  /** Card body copy and metadata. */
  eyebrow?: ReactNode;
  title: ReactNode;
  titleDir?: "auto" | "rtl" | "ltr";
  description?: ReactNode;
  meta?: ReactNode;
  bodyExtra?: ReactNode;
  footerLeft?: ReactNode;
  footerCta?: ReactNode;
  isFa?: boolean;
  /** Content rendered inside card body after the main link (tags, cart button, seller link). */
  afterBody?: ReactNode;
}

/**
 * Universal BYTE public card — unified Neobrutalist frame, accent bar, hover lift,
 * 4:3 photo treatment, overlay pills, typography hierarchy, and footer row.
 */
export function ByteCard({
  href,
  ariaLabel,
  verticalColor = "mustard",
  interactive = true,
  disabled = false,
  className,
  photoSrc,
  photoAlt = "",
  mediaFallback,
  topStartBadges,
  topEndBadge,
  bottomStartPill,
  topEndAction,
  iconHeader,
  eyebrow,
  title,
  titleDir,
  description,
  meta,
  bodyExtra,
  footerLeft,
  footerCta,
  isFa = true,
  afterBody,
}: ByteCardProps) {
  const color = getVerticalColor(verticalColor || "mustard");
  const Arrow = isFa ? ArrowLeft : ArrowRight;
  const hasMedia = photoSrc !== undefined || mediaFallback !== undefined;
  const showFooter = Boolean(footerLeft || footerCta);

  const mediaNode = hasMedia ? (
    <div className="relative aspect-[11/10] w-full overflow-hidden border-b-2 border-border bg-[var(--vertical-muted)]">
      {photoSrc ? (
        <>
          <ImageFrame
            src={photoSrc}
            alt={photoAlt}
            aspect="aspect-[11/10]"
            className="rounded-none border-0 [&_img]:transition-transform [&_img]:duration-200 [&_img]:ease-out group-hover:[&_img]:scale-[1.05] motion-reduce:transform-none motion-reduce:transition-none"
          />
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-panel-dark/70 via-panel-dark/20 to-transparent"
          />
        </>
      ) : (
        mediaFallback ?? <div className="h-full w-full bg-[var(--vertical-muted)]" />
      )}

      {topStartBadges && (
        <div className="pointer-events-none absolute top-2.5 start-2.5 z-10 flex flex-wrap items-center gap-1.5">
          {topStartBadges}
        </div>
      )}

      {topEndBadge && (
        <div className="pointer-events-none absolute top-2.5 end-2.5 z-10 flex items-center gap-1">
          {topEndBadge}
        </div>
      )}

      {bottomStartPill && (
        <div className="pointer-events-none absolute bottom-2.5 start-2.5 z-10">
          {bottomStartPill}
        </div>
      )}
    </div>
  ) : null;

  const iconHeaderNode = !hasMedia && iconHeader ? (
    <div
      className={cn(
        "flex items-center justify-between gap-2 border-b-2 border-border px-4 py-3",
        iconHeader.muted ? "bg-surface-dim" : "bg-[var(--vertical-muted)]",
      )}
    >
      <span
        className={cn(
          "flex size-10 shrink-0 items-center justify-center rounded-base border-2 border-border shadow-hard-xs",
          iconHeader.muted ? "bg-cream text-ink-soft" : "bg-surface text-[var(--vertical-primary)]",
        )}
      >
        {iconHeader.icon}
      </span>
      {iconHeader.badges && <div className="flex flex-wrap items-center gap-1.5">{iconHeader.badges}</div>}
    </div>
  ) : null;

  const bodyTextNode = (
    <>
      {eyebrow && <div className="mb-0.5">{eyebrow}</div>}

      <h3
        dir={titleDir}
        className="line-clamp-2 font-display text-sm font-extrabold leading-snug text-ink transition-colors group-hover:text-brand-deep sm:text-[15px]"
      >
        {title}
      </h3>

      {description && (
        <p className="body-fa mt-1 line-clamp-1 text-[11px] leading-5 text-ink-soft sm:text-xs">
          {description}
        </p>
      )}

      {meta && (
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-medium text-ink-soft">
          {meta}
        </div>
      )}

      {bodyExtra}

      {showFooter && (
        <div className="mt-2 flex items-center justify-between gap-2 border-t border-line pt-1.5 text-[11px]">
          <div className="min-w-0 flex-1 text-ink-soft">{footerLeft}</div>
          {footerCta && (
            <span
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-base border-2 border-border bg-surface px-2.5 py-1 text-ink shadow-hard-xs transition-colors duration-100 group-hover:bg-[var(--vertical-primary)] group-hover:text-[var(--vertical-text)]",
                isFa ? "font-body text-xs font-bold" : "font-mono text-[11px] font-bold uppercase tracking-widest",
              )}
            >
              {footerCta}
              <Arrow
                className="h-3.5 w-3.5 transition-transform duration-100 group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5 motion-reduce:transform-none motion-reduce:transition-none"
                aria-hidden
              />
            </span>
          )}
        </div>
      )}
    </>
  );

  const splitInteractiveCard = Boolean(href && (topEndAction || afterBody));

  const cardShellClass = cn(
    "byte-card-framed relative flex h-full min-w-0 flex-col overflow-hidden border-2 border-border border-s-4 border-s-[var(--vertical-primary)] bg-surface",
    interactive ? "byte-lift-face card-hover" : "group shadow-hard",
    disabled && "opacity-80",
    className,
  );

  const cardSurface =
    href && !splitInteractiveCard ? (
      <Surface
        {...color.data}
        variant={interactive ? "flat" : "raised"}
        interactive={false}
        asChild
        data-pixel-click={interactive ? "surface" : undefined}
        aria-disabled={disabled ? "true" : undefined}
        className={cardShellClass}
      >
        <Link
          href={href}
          aria-label={ariaLabel}
          className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          <div className="relative w-full min-w-0 overflow-hidden">
            {mediaNode}
            {iconHeaderNode}
          </div>
          <div className="flex min-w-0 flex-1 flex-col p-2.5 sm:p-3">{bodyTextNode}</div>
        </Link>
      </Surface>
    ) : (
      <Surface
        {...color.data}
        variant={interactive ? "flat" : "raised"}
        interactive={false}
        data-pixel-click={interactive ? "surface" : undefined}
        aria-disabled={disabled ? "true" : undefined}
        className={cardShellClass}
      >
        {href ? (
          <Link
            href={href}
            aria-label={ariaLabel}
            className="relative block w-full min-w-0 overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand"
          >
            {mediaNode}
            {iconHeaderNode}
          </Link>
        ) : (
          <div className="relative w-full min-w-0 overflow-hidden">
            {mediaNode}
            {iconHeaderNode}
          </div>
        )}

        {topEndAction}

        <div className="flex min-w-0 flex-1 flex-col p-2.5 sm:p-3">
          {href ? (
            <Link
              href={href}
              className="flex min-w-0 flex-1 flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand"
            >
              {bodyTextNode}
            </Link>
          ) : (
            <div className="flex min-w-0 flex-1 flex-col">{bodyTextNode}</div>
          )}
          {afterBody}
        </div>
      </Surface>
    );

  if (!interactive) {
    return cardSurface;
  }

  return (
    <div className={cn("byte-lift-shell group flex h-full min-w-0 flex-col", disabled && "opacity-80")}>
      <span aria-hidden className="byte-lift-shadow" />
      {cardSurface}
    </div>
  );
}

/** Universal Playlist / Thematic Collection card built on ByteCard. */
export function PlaylistCard({
  playlist,
  isFa,
  verticalColor,
}: {
  playlist: PublicPlaylistSummary;
  isFa: boolean;
  verticalColor?: string;
}) {
  const title = isFa ? playlist.titleFa : playlist.titleEn || playlist.titleFa;
  const description = isFa ? playlist.descriptionFa : playlist.descriptionEn || playlist.descriptionFa;
  const resolvedVertical = verticalColor ?? playlist.placements[0]?.verticalId ?? "mustard";
  const totalItems = playlist.recipeCount + playlist.articleCount + playlist.productCount;
  const coverImage = resolveFoodImage(playlist.coverImage, {
    verticalId: playlist.placements[0]?.verticalId,
    kind: "playlist",
    slug: playlist.slug,
  });

  return (
    <ByteCard
      className="playlist-card"
      href={`/playlists/${playlist.slug}`}
      ariaLabel={title}
      verticalColor={resolvedVertical}
      isFa={isFa}
      photoSrc={coverImage}
      photoAlt={(isFa ? playlist.coverAltFa : playlist.coverAltEn) || title}
      topStartBadges={
        <Badge variant="mustard" size="sm" className="gap-1 font-bold shadow-hard-xs">
          <ListVideo className="size-3" aria-hidden />
          {isFa ? "مجموعه" : "COLLECTION"}
        </Badge>
      }
      bottomStartPill={
        <ByteCardPhotoPill>
          <span>
            {isFa ? toPersianDigits(String(totalItems)) : totalItems} {isFa ? "مورد" : "items"}
          </span>
        </ByteCardPhotoPill>
      }
      title={title}
      titleDir="auto"
      description={description || undefined}
      meta={
        (playlist.recipeCount > 0 || playlist.articleCount > 0 || playlist.productCount > 0) && (
          <>
            {playlist.recipeCount > 0 && (
              <span className="inline-flex items-center gap-1">
                <ChefHat className="size-3.5 text-leaf-deep" aria-hidden />
                {isFa ? toPersianDigits(String(playlist.recipeCount)) : playlist.recipeCount}{" "}
                {isFa ? "دستور" : "recipes"}
              </span>
            )}
            {playlist.articleCount > 0 && (
              <span className="inline-flex items-center gap-1">
                <BookOpenText className="size-3.5 text-brand-deep" aria-hidden />
                {isFa ? toPersianDigits(String(playlist.articleCount)) : playlist.articleCount}{" "}
                {isFa ? "مقاله" : "articles"}
              </span>
            )}
            {playlist.productCount > 0 && (
              <span className="inline-flex items-center gap-1">
                <Package className="size-3.5 text-ink-soft" aria-hidden />
                {isFa ? toPersianDigits(String(playlist.productCount)) : playlist.productCount}{" "}
                {isFa ? "محصول" : "products"}
              </span>
            )}
          </>
        )
      }
      footerCta={isFa ? "مشاهده مجموعه" : "View collection"}
    />
  );
}

/** Universal Calculator / Kitchen Tool card built on ByteCard. */
export function ToolCard({
  href,
  icon,
  name,
  description,
  verticalColor = "mustard",
  verticalLabel,
  statusNotice,
  ctaLabel,
  lockedLabel,
  isFa,
  disabled = false,
}: {
  href?: string;
  icon: ReactNode;
  name: string;
  description: string;
  verticalColor?: string;
  verticalLabel?: string;
  statusNotice?: string | null;
  ctaLabel?: string | null;
  lockedLabel?: string | null;
  isFa: boolean;
  disabled?: boolean;
}) {
  const color = getVerticalColor(verticalColor || "mustard");

  return (
    <ByteCard
      className="tool-card"
      href={disabled ? undefined : href}
      ariaLabel={name}
      verticalColor={verticalColor}
      interactive={!disabled}
      disabled={disabled}
      isFa={isFa}
      iconHeader={{
        icon,
        muted: disabled,
        badges: statusNotice ? (
          <Badge
            variant="outline"
            size="sm"
            dir={isFa ? "rtl" : "ltr"}
            className="bg-surface font-body text-[11px] font-bold text-ink-soft shadow-hard-xs"
          >
            {statusNotice}
          </Badge>
        ) : verticalLabel ? (
          <Badge
            variant="vertical"
            size="sm"
            dir={isFa ? "rtl" : "ltr"}
            {...color.data}
            className={cn("font-bold shadow-hard-xs", color.chip)}
          >
            {verticalLabel}
          </Badge>
        ) : null,
      }}
      title={name}
      description={description}
      footerLeft={
        verticalLabel ? (
          <span
            className={cn(
              "inline-flex items-center gap-1.5 text-ink-soft",
              isFa ? "font-body text-xs font-medium" : "font-mono text-[10px] uppercase tracking-widest",
            )}
          >
            <span
              aria-hidden
              className="inline-block size-2 rounded-[2px] border border-border bg-[var(--vertical-primary)]"
            />
            <span className="truncate">{verticalLabel}</span>
          </span>
        ) : null
      }
      footerCta={!disabled ? (ctaLabel ?? undefined) : undefined}
      bodyExtra={
        !ctaLabel && lockedLabel ? (
          <div className="mt-3.5 border-t-2 border-line pt-2.5 text-end">
            <span
              className={cn(
                "font-bold text-ink-soft",
                isFa ? "font-body text-xs" : "font-mono text-[10px] uppercase",
              )}
            >
              {lockedLabel}
            </span>
          </div>
        ) : null
      }
    />
  );
}
