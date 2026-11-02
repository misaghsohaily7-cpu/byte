"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useLanguage } from "@/context/language-context";
import type { PublicMemberProfile } from "@/lib/repositories/usernames";
import { setLiveTabTitle } from "@/components/system/tab-title";

export function MemberProfileScreen({ member }: { member: PublicMemberProfile }) {
  const { isFa } = useLanguage();
  const browserTitle = member.name?.trim() || `@${member.username}`;
  useEffect(() => {
    setLiveTabTitle({ fa: browserTitle, en: browserTitle });
    return () => setLiveTabTitle(null);
  }, [browserTitle]);
  const recipes = member.recipes;
  const articles = member.articles;

  return (
    <main className="flex flex-1 flex-col">
      <section className="border-b-2 border-ink bg-cream">
        <div className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6 md:py-14">
          
          <div className="mt-5 flex flex-wrap items-center gap-4">
            {member.avatar ? (
              <img src={member.avatar} alt={member.name ?? `@${member.username}`} width={80} height={80} className="h-20 w-20 rounded-full border-2 border-ink object-cover shadow-hard-sm" />
            ) : (
              <span aria-hidden className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-ink bg-mustard font-mono text-2xl font-bold text-ink shadow-hard-sm">@</span>
            )}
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
          <Link href="/" className="mt-6 inline-flex min-h-10 items-center border-2 border-ink bg-surface px-3 font-mono text-[10px] font-bold uppercase tracking-widest shadow-hard-sm hover:bg-surface-dim">
            {isFa ? "بازگشت به بایت" : "Back to BYTE"}
          </Link>
        </div>
      </section>

      <section className="flex-1 bg-surface-dim">
        <div className="mx-auto grid w-full max-w-4xl gap-8 px-4 py-8 sm:px-6 md:grid-cols-2 md:py-10">
          <div>
            <h2 className="font-mono text-xs font-bold uppercase tracking-[0.2em]">{isFa ? "دستورهای منتشرشده" : "Published recipes"} <span dir="ltr">({recipes.length})</span></h2>
            {recipes.length === 0 ? <div className="mt-4 border-2 border-dashed border-line bg-surface px-4 py-5"><p className="text-sm leading-6 text-ink-soft">{isFa ? "هنوز دستور عمومی برای نمایش در این پروفایل منتشر نشده است." : "No public recipes are available on this profile yet."}</p><Link href="/recipes" className="mt-3 inline-flex min-h-10 items-center font-mono text-[10px] font-bold uppercase tracking-widest text-brand-deep underline underline-offset-4">{isFa ? "رفتن به دستورها" : "Browse recipes"}</Link></div> : (
              <ul className="mt-4 space-y-2">{recipes.map((recipe) => (
                <li key={recipe.slug}><Link href={`/recipes/${recipe.slug}`} className="block min-h-12 surface-raised-sm px-3 py-3 text-sm font-semibold hover:bg-surface-dim">
                  {isFa ? recipe.titleFa : recipe.titleEn}
                </Link></li>
              ))}</ul>
            )}
          </div>
          <div>
            <h2 className="font-mono text-xs font-bold uppercase tracking-[0.2em]">{isFa ? "مقاله‌های منتشرشده" : "Published articles"} <span dir="ltr">({articles.length})</span></h2>
            {articles.length === 0 ? <div className="mt-4 border-2 border-dashed border-line bg-surface px-4 py-5"><p className="text-sm leading-6 text-ink-soft">{isFa ? "هنوز مقالهٔ عمومی برای نمایش در این پروفایل منتشر نشده است." : "No public articles are available on this profile yet."}</p><Link href="/log" className="mt-3 inline-flex min-h-10 items-center font-mono text-[10px] font-bold uppercase tracking-widest text-brand-deep underline underline-offset-4">{isFa ? "رفتن به یادداشت‌ها" : "Browse articles"}</Link></div> : (
              <ul className="mt-4 space-y-2">{articles.map((article) => (
                <li key={article.slug}><Link href={`/log/${article.slug}`} className="block min-h-12 surface-raised-sm px-3 py-3 text-sm font-semibold hover:bg-surface-dim">
                  {isFa ? article.titleFa : article.titleEn}
                </Link></li>
              ))}</ul>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
