"use client";

import { Award, BadgeCheck, Gem, Instagram, Medal, Trophy, Utensils } from "lucide-react";
import Link from "next/link";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";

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
import { FollowButton } from "@/components/social/follow-button";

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
  followerCount = 0,
}: {
  creator: CreatorPublic;
  recipeCount: number;
  /** I7 — referral tier badge (none = no badge) */
  tier?: ReferralTier;
  /** Phase 4B — initial on-platform follower count */
  followerCount?: number;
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
    <section className="border-b-2 border-border bg-cream">
      <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6 md:py-14">
        

        <div className="mt-5 flex flex-col items-center gap-5 text-center sm:flex-row sm:items-end sm:text-start">
          {/* avatar + verified */}
          <div className="relative shrink-0">
            <Avatar className="size-20 shadow-shadow sm:size-28">
              {creator.avatar ? <AvatarImage src={creator.avatar} alt={displayName} /> : null}
              <AvatarFallback className="font-mono text-2xl font-bold text-ink-soft">
                {displayName.replace(/^@/, "").slice(0, 1).toUpperCase()}
              </AvatarFallback>
            </Avatar>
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
                  className={`inline-flex items-center gap-1 rounded-base border-2 border-border px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest ${color.chip}`}
                >
                  <span>{isFa ? "حوزهٔ اعلام‌شده:" : "SELF-REPORTED:"}</span>
                  {isFa ? vertical.name_fa : vertical.name_en}
                </span>
              )}
            </p>
            {/* An admin review confirms the submitted Instagram profile, not a professional qualification. */}
            {showVerifiedBadge(creator.isVerified) && (
              <span className="mt-2 inline-flex items-center gap-1 rounded-base border-2 border-leaf-deep bg-leaf/15 px-2 py-1 font-mono text-[10px] font-bold tracking-wide text-leaf-deep">
                <BadgeCheck className="size-3.5" aria-hidden />
                {isFa ? "حساب اینستاگرام بررسی‌شده توسط بایت" : "Instagram profile reviewed by BYTE"}
              </span>
            )}
            {/* I7 — referral tier badge */}
            {tier && tier !== "none" && (
              <Badge variant="mustard" className="ms-2 mt-2 gap-1 px-2 py-1 text-[10px]">
                <Trophy className="size-3.5" aria-hidden />
                {isFa ? `سطح دعوت: ${referralLabel}` : `Invite tier: ${referralLabel}`}
              </Badge>
            )}
            {/* I8 — activity tier badge (bronze is the default → no badge) */}
            {isActivityTier(creator.activityTier) && creator.activityTier !== "bronze" && (
              <Badge
                variant="outline"
                className={`ms-2 mt-2 gap-1 px-2 py-1 text-[10px] ${TIER_CONFIG[creator.activityTier].chip}`}
              >
                {creator.activityTier === "platinum" ? (
                  <Gem className="size-3.5" aria-hidden />
                ) : creator.activityTier === "gold" ? (
                  <Trophy className="size-3.5" aria-hidden />
                ) : creator.activityTier === "silver" ? (
                  <Medal className="size-3.5" aria-hidden />
                ) : (
                  <Award className="size-3.5" aria-hidden />
                )}
                {isFa ? `نشان فعالیت: ${activityLabel}` : `Activity badge: ${activityLabel}`}
              </Badge>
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
        <div className="mt-7 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <FollowButton
            targetType="creator"
            targetId={creator.id}
            initialCount={followerCount}
          />
          <a
            href={instagramUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-[48px] items-center justify-center gap-2 rounded-base border-2 border-border bg-ink px-5 font-mono text-xs font-bold tracking-widest text-cream shadow-hard-sm transition-colors hover:bg-ink-soft"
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
