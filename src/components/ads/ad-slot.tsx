"use client";

import { useEffect } from "react";
import { useLanguage } from "@/context/language-context";
import type { AdSlot as AdSlotName } from "@/lib/ads";
import type { PublicAdBanner } from "@/lib/repositories/ads";
import { cn } from "@/lib/utils";
import { trackAdOrSponsorImpression, useAdFreePaidMember } from "./ad-client-utils";

const IMAGE_SIZE_CLASSES: Record<AdSlotName, string> = {
  top_leaderboard: "max-h-24 w-full object-cover sm:max-h-28",
  home_hero_below: "max-h-32 w-full object-cover sm:max-h-36",
  home_infeed: "max-h-32 w-full object-cover",
  home_rail_top: "max-h-[320px] w-full object-cover",
  home_rail_sticky: "max-h-[600px] w-full object-cover",
  detail_sidebar: "max-h-[600px] w-full object-cover",
};

export function AdSlot({
  slot,
  ad,
  className,
}: {
  slot: AdSlotName;
  ad?: PublicAdBanner | null;
  className?: string;
}) {
  const { isFa } = useLanguage();
  const { isPaidMember, resolved } = useAdFreePaidMember();
  const adId = ad?.id ?? null;

  useEffect(() => {
    if (!adId || !resolved || isPaidMember) return;
    trackAdOrSponsorImpression("ad", adId);
  }, [adId, resolved, isPaidMember]);

  if (!ad || isPaidMember) return null;

  const isExternal = ad.targetUrl.startsWith("https://");
  const badgeText =
    (isFa ? ad.badgeLabelFa : ad.badgeLabelEn)?.trim() || (isFa ? "تبلیغ" : "Sponsored");
  const altText = (isFa ? ad.altFa : ad.altEn || ad.altFa) || badgeText;
  const label = ad.sponsorName ? `${badgeText} · ${ad.sponsorName}` : badgeText;

  const box = (
    <aside
      aria-label={label}
      data-ad-slot={slot}
      className={cn(
        "overflow-hidden rounded-base border-2 border-border bg-surface shadow-hard-sm",
        slot === "top_leaderboard" && "mx-auto w-full max-w-5xl",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2 border-b border-line bg-surface-dim px-2.5 py-1 font-mono text-[9px] font-bold uppercase tracking-wider text-ink-soft">
        <span>{badgeText}</span>
        {ad.sponsorName && <span className="truncate text-ink">{ad.sponsorName}</span>}
      </div>
      <a
        href={`/api/ads/click/${ad.id}`}
        rel="sponsored noopener noreferrer"
        target={isExternal ? "_blank" : undefined}
        className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
      >
        <picture>
          {ad.mobileImageUrl && (
            <source media="(max-width: 639px)" srcSet={ad.mobileImageUrl} />
          )}
          <img
            src={ad.imageUrl}
            alt={altText}
            loading={slot === "top_leaderboard" ? "eager" : "lazy"}
            decoding="async"
            className={cn("block bg-cream", IMAGE_SIZE_CLASSES[slot])}
          />
        </picture>
      </a>
    </aside>
  );

  if (slot === "top_leaderboard") {
    return (
      <div className="border-b-2 border-border bg-surface-dim px-4 py-2.5 sm:px-6">
        {box}
      </div>
    );
  }

  return box;
}
