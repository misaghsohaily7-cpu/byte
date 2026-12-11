"use client";

import { useEffect } from "react";
import { ArrowUpRight, Sparkles } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { Badge } from "@/components/ui/badge";
import { SPONSOR_TIER_META, type PublicSponsor, type SponsorTier } from "@/lib/sponsors";
import { cn } from "@/lib/utils";
import { trackAdOrSponsorImpression } from "./ad-client-utils";

const TIER_BADGE: Record<SponsorTier, "solidBrand" | "mustard" | "muted" | "outline"> = {
  platinum: "solidBrand",
  gold: "mustard",
  silver: "muted",
  community: "outline",
};

export function SponsorStrip({
  sponsors,
  variant = "home",
  className,
}: {
  sponsors: PublicSponsor[];
  variant?: "home" | "footer" | "article";
  className?: string;
}) {
  const { isFa } = useLanguage();
  const sponsorIdsKey = sponsors?.map((s) => s.id).join(",") ?? "";

  useEffect(() => {
    if (!sponsorIdsKey) return;
    for (const id of sponsorIdsKey.split(",")) {
      if (id) trackAdOrSponsorImpression("sponsor", id);
    }
  }, [sponsorIdsKey]);

  if (!sponsors || sponsors.length === 0) return null;

  return (
    <section
      aria-label={isFa ? "حامیان و اسپانسرهای بایت" : "BYTE Official Sponsors"}
      className={cn(
        "border-t-2 border-border bg-surface-dim",
        variant === "home" && "border-b-2",
        className,
      )}
    >
      <div className="mx-auto w-full max-w-[var(--shell-page)] px-4 py-6 sm:px-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="size-4 text-brand-deep" aria-hidden />
            <h2 className="font-display text-sm font-bold text-ink sm:text-base">
              {isFa ? "با حمایت رسمی برندهای همکار بایت" : "Supported by BYTE Brand Sponsors"}
            </h2>
          </div>
          <span className="text-xs text-ink-soft">
            {isFa ? "همکاری رسمی" : "Official Partners"}
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {sponsors.map((sponsor) => {
            const name = isFa ? sponsor.nameFa : sponsor.nameEn || sponsor.nameFa;
            const tagline = isFa ? sponsor.taglineFa : sponsor.taglineEn || sponsor.taglineFa;
            const badge =
              (isFa ? sponsor.badgeFa : sponsor.badgeEn)?.trim() ||
              (isFa ? SPONSOR_TIER_META[sponsor.tier].labelFa : SPONSOR_TIER_META[sponsor.tier].labelEn);
            const isExternal = sponsor.targetUrl.startsWith("https://");

            return (
              <a
                key={sponsor.id}
                href={`/api/sponsors/click/${sponsor.id}`}
                rel="sponsored noopener noreferrer"
                target={isExternal ? "_blank" : undefined}
                className="group flex items-center gap-3 rounded-base border-2 border-border bg-surface p-3 shadow-hard-sm transition-all hover:-translate-y-0.5 hover:bg-cream"
              >
                <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-base border border-line bg-cream p-1.5">
                  <img
                    src={sponsor.logoUrl}
                    alt={name}
                    loading="lazy"
                    decoding="async"
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <Badge variant={TIER_BADGE[sponsor.tier]} size="xs">
                    {badge}
                  </Badge>
                  <p className="mt-1 flex items-center gap-1 truncate font-display text-sm font-bold text-ink group-hover:text-brand-deep">
                    <span className="truncate">{name}</span>
                    <ArrowUpRight className="size-3.5 shrink-0 text-ink-soft" aria-hidden />
                  </p>
                  {tagline && (
                    <p className="mt-0.5 line-clamp-1 text-[11px] text-ink-soft">{tagline}</p>
                  )}
                </div>
              </a>
            );
          })}
        </div>
      </div>
    </section>
  );
}
