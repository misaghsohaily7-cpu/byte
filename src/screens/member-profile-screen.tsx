"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Award, ChefHat, Flame } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { UI } from "@/data/client";
import type { PublicMemberProfile } from "@/lib/repositories/usernames";
import type { UserCookLogSummary } from "@/lib/repositories/cook-log";
import { toPersianDigits } from "@/lib/design/numbers";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Surface } from "@/components/ui/surface";
import { setLiveTabTitle } from "@/components/system/tab-title";
import { cn } from "@/lib/utils";

export function MemberProfileScreen({
  member,
  cookSummary,
}: {
  member: PublicMemberProfile;
  cookSummary?: UserCookLogSummary;
}) {
  const { isFa } = useLanguage();
  const socialUi = (UI as Record<string, Record<string, string> | undefined>).social;
  const label = (key: string, faFallback: string, enFallback: string): string => {
    const picked = socialUi?.[isFa ? `${key}_fa` : `${key}_en`];
    return picked || (isFa ? faFallback : enFallback);
  };
  const formatNum = (val: number | string) => (isFa ? toPersianDigits(String(val)) : String(val));

  const browserTitle = member.name?.trim() || `@${member.username}`;
  useEffect(() => {
    setLiveTabTitle({ fa: browserTitle, en: browserTitle });
    return () => setLiveTabTitle(null);
  }, [browserTitle]);
  const recipes = member.recipes;
  const articles = member.articles;
  const unlockedBadges = cookSummary?.badges.filter((badge) => badge.unlocked) ?? [];
  const hasCookActivity = Boolean(cookSummary && cookSummary.totalCooks > 0);

  return (
    <div className="flex flex-1 flex-col">
      <section className="border-b-2 border-border bg-cream">
        <div className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6 md:py-14">
          
          <div className="mt-5 flex flex-wrap items-center gap-4">
            <Avatar className="size-20 shrink-0 shadow-hard-sm">
              {member.avatar ? <AvatarImage src={member.avatar} alt={member.name ?? `@${member.username}`} /> : null}
              <AvatarFallback className="bg-mustard font-mono text-2xl font-bold text-ink-on-accent">@</AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <h1 dir="ltr" className="font-mono text-3xl font-bold leading-tight text-brand-deep sm:text-4xl">@{member.username}</h1>
              {member.name?.trim() && <p dir="auto" className="mt-2 font-display text-sm font-semibold text-ink-soft">{member.name.trim()}</p>}
            </div>
          </div>
          {(member.bioFa || member.bioEn) && (
            <div className="mt-6 space-y-2">
              {member.bioFa && <p dir="rtl" className="border-s-4 border-brand ps-4 text-base leading-8 text-ink-soft">{member.bioFa}</p>}
              {member.bioEn && <p dir="ltr" className="border-s-4 border-line ps-4 text-sm leading-7 text-ink-soft">{member.bioEn}</p>}
            </div>
          )}
          <Button asChild size="sm" variant="outline" className="mt-6">
            <Link href="/">{isFa ? "بازگشت به بایت" : "Back to BYTE"}</Link>
          </Button>
        </div>
      </section>

      {hasCookActivity && cookSummary && (
        <section className="border-b-2 border-border bg-surface">
          <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6 md:py-10">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="inline-flex items-center gap-2 font-display text-lg font-bold text-ink">
                <Award className="h-5 w-5 text-brand-deep" aria-hidden />
                {label("badges_heading", "نشان‌های آشپزخانه", "Kitchen Badges")}
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="mustard" className="gap-1.5 text-xs">
                  <ChefHat className="h-3.5 w-3.5" aria-hidden />
                  <span className={cn(!isFa && "font-mono")}>
                    {formatNum(cookSummary.totalCooks)}{" "}
                    {label("total_cooks", "پخت ثبت‌شده", "Logged cooks")}
                  </span>
                </Badge>
                {cookSummary.currentWeekStreak > 0 && (
                  <Badge variant="solidLeaf" className="gap-1.5 text-xs">
                    <Flame className="h-3.5 w-3.5" aria-hidden />
                    <span className={cn(!isFa && "font-mono")}>
                      {formatNum(cookSummary.currentWeekStreak)}{" "}
                      {label("streak_weeks", "هفته پیاپی", "week streak")}
                    </span>
                  </Badge>
                )}
              </div>
            </div>

            {unlockedBadges.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2.5">
                {unlockedBadges.map((badge) => (
                  <Surface
                    key={badge.id}
                    variant="raised-sm"
                    className="inline-flex items-center gap-2 bg-cream px-3 py-2"
                    title={isFa ? badge.hintFa : badge.hintEn}
                  >
                    <Award className="h-4 w-4 shrink-0 text-mustard-deep" aria-hidden />
                    <div>
                      <p className="text-xs font-bold text-ink">
                        {isFa ? badge.labelFa : badge.labelEn}
                      </p>
                      <p className="text-[11px] text-ink-soft">
                        {isFa ? badge.hintFa : badge.hintEn}
                      </p>
                    </div>
                  </Surface>
                ))}
              </div>
            )}

            {cookSummary.recentCooks.length > 0 && (
              <div className="mt-6">
                <h3 className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-ink-soft">
                  {label("recent_cooks", "آخرین پخت‌ها", "Recent Cooks")}
                </h3>
                <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                  {cookSummary.recentCooks.map((cook) => (
                    <li key={cook.id}>
                      <Link
                        href={`/recipes/${cook.recipeSlug}/${cook.variationSlug}`}
                        className="flex min-h-12 items-center justify-between gap-2 surface-raised-sm bg-cream px-3 py-2.5 text-sm font-semibold hover:bg-surface-dim"
                      >
                        <span className="truncate">
                          {isFa ? cook.titleFa : cook.titleEn || cook.titleFa}
                        </span>
                        {(isFa ? cook.variationFa : cook.variationEn) && (
                          <span className="shrink-0 text-xs font-normal text-ink-soft">
                            {isFa ? cook.variationFa : cook.variationEn}
                          </span>
                        )}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>
      )}

      <section className="flex-1 bg-surface-dim">
        <div className="mx-auto grid w-full max-w-4xl gap-8 px-4 py-8 sm:px-6 md:grid-cols-2 md:py-10">
          <div>
            <h2 className="font-mono text-xs font-bold uppercase tracking-[0.2em]">{isFa ? "دستورهای منتشرشده" : "Published recipes"} <span dir="ltr">({recipes.length})</span></h2>
            {recipes.length === 0 ? <Surface variant="dashed" className="mt-4 px-4 py-5"><p className="text-sm leading-6 text-ink-soft">{isFa ? "هنوز دستور عمومی برای نمایش در این پروفایل منتشر نشده است." : "No public recipes are available on this profile yet."}</p><Link href="/recipes" className="mt-3 inline-flex min-h-10 items-center font-mono text-[10px] font-bold uppercase tracking-widest text-brand-deep underline underline-offset-4">{isFa ? "رفتن به دستورها" : "Browse recipes"}</Link></Surface> : (
              <ul className="mt-4 space-y-2">{recipes.map((recipe) => (
                <li key={recipe.slug}><Link href={`/recipes/${recipe.slug}`} className="block min-h-12 surface-raised-sm px-3 py-3 text-sm font-semibold hover:bg-surface-dim">
                  {isFa ? recipe.titleFa : recipe.titleEn}
                </Link></li>
              ))}</ul>
            )}
          </div>
          <div>
            <h2 className="font-mono text-xs font-bold uppercase tracking-[0.2em]">{isFa ? "مقاله‌های منتشرشده" : "Published articles"} <span dir="ltr">({articles.length})</span></h2>
            {articles.length === 0 ? <Surface variant="dashed" className="mt-4 px-4 py-5"><p className="text-sm leading-6 text-ink-soft">{isFa ? "هنوز مقالهٔ عمومی برای نمایش در این پروفایل منتشر نشده است." : "No public articles are available on this profile yet."}</p><Link href="/log" className="mt-3 inline-flex min-h-10 items-center font-mono text-[10px] font-bold uppercase tracking-widest text-brand-deep underline underline-offset-4">{isFa ? "رفتن به یادداشت‌ها" : "Browse articles"}</Link></Surface> : (
              <ul className="mt-4 space-y-2">{articles.map((article) => (
                <li key={article.slug}><Link href={`/log/${article.slug}`} className="block min-h-12 surface-raised-sm px-3 py-3 text-sm font-semibold hover:bg-surface-dim">
                  {isFa ? article.titleFa : article.titleEn}
                </Link></li>
              ))}</ul>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
