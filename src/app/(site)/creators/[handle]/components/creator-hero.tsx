"use client";

import { BadgeCheck, Instagram, Utensils } from "lucide-react";
import Link from "next/link";

import { useLanguage } from "@/context/language-context";
import { useContent } from "@/data/client";
import { getVerticalColor } from "@/lib/vertical-colors";
import { formatFollowers } from "@/lib/creator-format";
import { toLatinDigits } from "@/lib/design/numbers";
import { showVerifiedBadge } from "@/lib/instagram/verification";
import { TIER_LABEL, type ReferralTier } from "@/lib/referral/referral-tiers";
import { isActivityTier, TIER_CONFIG } from "@/lib/tiers/tier-types";
import type { CreatorPublic } from "../creator-types";
import { memberProfileHref } from "@/lib/username";

/**
 * CREATOR HERO (I3) — the page's first impression, tuned for the Instagram
 * in-app browser: big avatar, reviewed-profile badge, bilingual name, handle link,
 * followers, specialty chip, both bios, and the PRIMARY "Follow on
 * Instagram" CTA (full-width on mobile).
 */
export function CreatorHero({
  creator,
  recipeCount,
  tier,
}: {
  creator: CreatorPublic;
  recipeCount: number;
  /** I7 — referral tier badge (none = no badge) */
  tier?: ReferralTier;
}) {
  const { getVertical } = useContent();
  const { isFa } = useLanguage();
  const vertical = creator.specialty ? getVertical(creator.specialty) : undefined;
  const color = getVerticalColor(vertical?.color ?? "mustard");
  const followers = formatFollowers(creator.instagramFollowers);
  const displayName = creator.name ?? `@${creator.instagramHandle}`;
  const instagramUrl = `https://instagram.com/${creator.instagramHandle}`;
  const referralLabel = tier && tier !== "none"
    ? isFa
      ? ({ community_builder: "سازندهٔ جامعه", top_creator: "سازندهٔ برتر", platform_ambassador: "سفیر پلتفرم" } as const)[tier]
      : TIER_LABEL[tier]
    : "";
  const activityLabel = isFa
    ? ({ bronze: "برنزی", silver: "نقره‌ای", gold: "طلایی", platinum: "پلاتینیوم" } as const)[creator.activityTier as keyof typeof TIER_CONFIG]
    : (isActivityTier(creator.activityTier) ? TIER_CONFIG[creator.activityTier].label : "");

  return (
    <section className="border-b-2 border-ink bg-cream">
      <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6 md:py-14">
        

        <div className="mt-5 flex flex-col items-center gap-5 text-center sm:flex-row sm:items-end sm:text-start">
          {/* avatar + verified */}
          <div className="relative shrink-0">
            {creator.avatar ? (
              <img
                src={creator.avatar}
                alt={displayName}
                width={120}
                height={120}
                className="h-20 w-20 rounded-full border-2 border-ink object-cover shadow-hard sm:h-28 sm:w-28"
              />
            ) : (
              <span className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-ink bg-surface-dim font-mono text-2xl font-bold text-ink-soft shadow-hard sm:h-28 sm:w-28">
                {displayName.replace(/^@/, "").slice(0, 1).toUpperCase()}
              </span>
            )}
            {creator.isVerified && (
              <BadgeCheck
                aria-hidden="true"
                className="absolute -bottom-1 end-0 h-7 w-7 rounded-full bg-cream text-brand sm:h-9 sm:w-9"
              />
            )}
          </div>

          <div className="min-w-0">
            <h1 className="font-display text-3xl font-bold leading-tight sm:text-4xl" dir="auto">
              {displayName}
            </h1>
            <p className="mt-1 flex flex-wrap items-center justify-center gap-2 font-mono text-xs text-ink-soft sm:justify-start">
              {creator.username && (
                <Link href={memberProfileHref(creator.username)} dir="ltr" className="inline-flex min-h-[32px] items-center font-bold text-brand-deep underline decoration-dotted underline-offset-4 hover:text-brand">
                  @{creator.username}
                </Link>
              )}
              {creator.username && <span aria-hidden>·</span>}
              <a
                href={instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[32px] items-center gap-1 font-bold text-ink hover:text-brand-deep"
              >
                <Instagram className="h-3.5 w-3.5" aria-hidden />@{creator.instagramHandle}
              </a>
              {followers && (
                <>
                  <span aria-hidden>·</span>
                  <span dir="ltr">{followers} {isFa ? "دنبال‌کننده" : "followers"}</span>
                </>
              )}
              {vertical && (
                <span
                  {...color.data}
                  className={`inline-flex items-center gap-1 border-2 border-ink px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest ${color.chip}`}
                >
                  <span>{isFa ? "حوزهٔ اعلام‌شده:" : "SELF-REPORTED:"}</span>
                  {isFa ? vertical.name_fa : vertical.name_en}
                </span>
              )}
            </p>
            {/* An admin review confirms the submitted Instagram profile, not a professional qualification. */}
            {showVerifiedBadge(creator.isVerified) && (
              <span className="mt-2 inline-flex items-center gap-1 border-2 border-leaf-deep bg-leaf/15 px-2 py-1 font-mono text-[10px] font-bold tracking-wide text-leaf-deep">
                <BadgeCheck className="size-3.5" aria-hidden />
                {isFa ? "حساب اینستاگرام بررسی‌شده توسط بایت" : "Instagram profile reviewed by BYTE"}
              </span>
            )}
            {/* I7 — referral tier badge */}
            {tier && tier !== "none" && (
              <span className="ms-2 mt-2 inline-flex items-center gap-1 border-2 border-ink bg-mustard px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-on-accent">
                🏆 {isFa ? `سطح دعوت: ${referralLabel}` : `Invite tier: ${referralLabel}`}
              </span>
            )}
            {/* I8 — activity tier badge (bronze is the default → no badge) */}
            {isActivityTier(creator.activityTier) && creator.activityTier !== "bronze" && (
              <span
                className={`ms-2 mt-2 inline-flex items-center gap-1 border-2 px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-widest ${TIER_CONFIG[creator.activityTier].chip}`}
              >
                {TIER_CONFIG[creator.activityTier].icon} {isFa ? `نشان فعالیت: ${activityLabel}` : `Activity badge: ${activityLabel}`}
              </span>
            )}
          </div>
        </div>

        {/* bios */}
        {(creator.bioFa || creator.bioEn) && (
          <div className="mt-6 space-y-2">
            {creator.bioFa && (
              <p dir="rtl" className="body-fa-lg mx-auto max-w-[65ch] text-ink sm:mx-0">
                {creator.bioFa}
              </p>
            )}
            {creator.bioEn && (
              <p dir="ltr" className="body-fa mx-auto max-w-[65ch] text-ink-soft sm:mx-0">{creator.bioEn}</p>
            )}
          </div>
        )}

        {/* CTAs */}
        <div className="mt-7 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <a
            href={instagramUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-[48px] items-center justify-center gap-2 border-2 border-ink bg-ink px-5 font-mono text-xs font-bold tracking-widest text-cream shadow-hard-sm transition-colors hover:bg-ink-soft"
          >
            <Instagram className="h-4 w-4" aria-hidden /> {isFa ? "دیدن صفحهٔ اینستاگرام" : "View Instagram profile"}
          </a>
          <a
            href="#recipes"
            dir="ltr"
            className="flex min-h-[48px] items-center justify-center gap-2 surface-raised-sm px-5 font-mono text-xs font-bold uppercase tracking-widest transition-colors hover:bg-surface-dim"
          >
            <Utensils className="h-4 w-4" aria-hidden />
            {isFa ? `دیدن ${toLatinDigits(recipeCount)} دستور` : `View ${toLatinDigits(recipeCount)} recipe${recipeCount === 1 ? "" : "s"}`}
          </a>
        </div>
      </div>
    </section>
  );
}
