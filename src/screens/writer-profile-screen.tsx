"use client";

import { useEffect } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, BookOpen, BriefcaseBusiness, ChefHat, ExternalLink, GraduationCap, Languages, MapPin, Sparkles } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/context/language-context";
import type { LucideIcon } from "lucide-react";
import type { EditorialProfile } from "@/lib/schemas/editorial-profile";
import { setLiveTabTitle } from "@/components/system/tab-title";

type WriterViewModel = {
  name: string;
  username: string | null;
  title: string | null;
  role: string;
  avatar: string | null;
  slug: string;
  bioFa: string | null;
  bioEn: string | null;
  profile: EditorialProfile;
  articles: Array<{ slug: string; titleFa: string; titleEn: string; date: string }>;
  recipes: Array<{ slug: string; titleFa: string; titleEn: string; variationCount: number }>;
  authoredVariations: Array<{ familySlug: string; familyTitleFa: string; familyTitleEn: string; slug: string; nameFa: string; nameEn: string }>;
};

function localized(fa: string | null | undefined, en: string | null | undefined, isFa: boolean) {
  return (isFa ? fa || en : en || fa)?.trim() ?? "";
}

function SectionHeading({ icon: Icon, fa, en, id }: { icon: LucideIcon; fa: string; en: string; id?: string }) {
  const { isFa } = useLanguage();
  return <h2 id={id} className="flex items-center gap-2 font-display text-lg font-bold text-ink"><Icon className="h-5 w-5 text-brand-deep" aria-hidden />{isFa ? fa : en}</h2>;
}

export function WriterProfileScreen({ author }: { author: WriterViewModel }) {
  const { isFa } = useLanguage();
  const BackArrow = isFa ? ArrowRight : ArrowLeft;
  const RowArrow = isFa ? ArrowLeft : ArrowRight;
  const browserTitle = author.name + (author.title ? ` — ${author.title}` : "");
  useEffect(() => {
    setLiveTabTitle({ fa: browserTitle, en: browserTitle });
    return () => setLiveTabTitle(null);
  }, [browserTitle]);
  const p = author.profile;
  const editor = ["admin", "editor", "staff"].includes(author.role);
  const title = localized(p.headlineFa, p.headlineEn, isFa) || author.title || (editor ? (isFa ? "عضو تیم تحریریه" : "Editorial team member") : (isFa ? "نویسندهٔ بایت" : "BYTE writer"));
  const bio = localized(author.bioFa, author.bioEn, isFa);
  const expertise = isFa ? (p.expertiseFa.length ? p.expertiseFa : p.expertiseEn) : (p.expertiseEn.length ? p.expertiseEn : p.expertiseFa);
  const experience = isFa ? (p.experienceFa.length ? p.experienceFa : p.experienceEn) : (p.experienceEn.length ? p.experienceEn : p.experienceFa);
  const education = isFa ? (p.educationFa.length ? p.educationFa : p.educationEn) : (p.educationEn.length ? p.educationEn : p.educationFa);
  const languages = isFa ? (p.languagesFa.length ? p.languagesFa : p.languagesEn) : (p.languagesEn.length ? p.languagesEn : p.languagesFa);
  const location = localized(p.locationFa, p.locationEn, isFa);

  return (
    <div className="flex flex-1 flex-col bg-cream">
      <nav aria-label={isFa ? "مسیر صفحه" : "Breadcrumb"} className="mx-auto w-full max-w-6xl px-4 pt-6 sm:px-6 lg:px-8">
        <Link href="/" className="inline-flex min-h-11 items-center gap-2 font-mono text-xs font-bold text-brand-deep underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-deep">
          <BackArrow className="h-4 w-4" aria-hidden />{isFa ? "بازگشت به بایت" : "Back to BYTE"}
        </Link>
      </nav>

      <section className="mx-auto w-full max-w-6xl px-4 pb-8 pt-4 sm:px-6 lg:px-8 lg:pb-12">
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(260px,0.78fr)_minmax(0,1.65fr)]">
          <aside className="surface-raised overflow-hidden border-s-4 border-brand-deep">
            <div dir="auto" className="bg-ink px-5 py-3 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-mustard">{isFa ? "پروفایل عمومی · BYTE" : "BYTE · PUBLIC PROFILE"}</div>
            <div className="p-5 sm:p-7">
              <div className="flex items-center gap-4 lg:flex-col lg:items-start">
                <Avatar className="size-24 shrink-0 shadow-shadow sm:size-28">
                  {author.avatar ? <AvatarImage src={author.avatar} alt={author.name} /> : null}
                  <AvatarFallback className="bg-mustard font-display text-4xl font-bold text-ink-on-accent">{author.name.slice(0, 1)}</AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-brand-deep">{editor ? (isFa ? "تیم تحریریه" : "EDITORIAL TEAM") : (isFa ? "نویسندهٔ بایت" : "BYTE WRITER")}</p>
                  <h1 dir="auto" className="mt-2 break-words font-display text-2xl font-bold leading-tight text-ink sm:text-3xl">{author.name}</h1>
                  {author.username && <p dir="ltr" className="mt-1 font-mono text-xs text-ink-soft">@{author.username}</p>}
                </div>
              </div>
              <p className="mt-5 border-s-4 border-brand-deep ps-3">
                <span className="block font-mono text-[9px] font-bold uppercase tracking-widest text-ink-soft">{isFa ? "عنوان اعلام‌شده" : "SELF-DESCRIBED TITLE"}</span>
                <span dir="auto" className="mt-1 block font-display text-base font-semibold leading-7 text-ink">{title}</span>
              </p>
              {location && <p className="mt-4 flex items-center gap-2 text-sm text-ink-soft"><MapPin className="h-4 w-4 shrink-0" aria-hidden /><span dir="auto">{location}</span></p>}
              {p.socialLinks.length > 0 && <div className="mt-6 flex flex-wrap gap-2" aria-label={isFa ? "پیوندهای عمومی" : "Public links"}>{p.socialLinks.map((link, i) => <Button key={link.url + i} asChild variant="outline" size="sm"><a href={link.url} target="_blank" rel="noopener noreferrer" className="font-body text-sm font-semibold normal-case tracking-normal">{localized(link.labelFa, link.labelEn, isFa) || new URL(link.url).hostname}<ExternalLink className="h-3.5 w-3.5" aria-hidden /></a></Button>)}</div>}
            </div>
          </aside>

          <div className="space-y-5">
            <section className="surface-raised p-5 sm:p-7" aria-labelledby="writer-about-heading">
              <div className="flex items-center gap-2 text-brand-deep"><Sparkles className="h-4 w-4" aria-hidden /><p className="font-mono text-[10px] font-bold uppercase tracking-[0.22em]">{editor ? (isFa ? "معرفی تیم تحریریه" : "ABOUT THE EDITORIAL TEAM") : (isFa ? "معرفی نویسنده" : "ABOUT THE WRITER")}</p></div>
              <h2 id="writer-about-heading" className="mt-3 font-display text-xl font-bold">{isFa ? "دربارهٔ نویسنده" : "About"}</h2>
              {bio ? <p dir={isFa ? "rtl" : "ltr"} className="mt-3 whitespace-pre-line text-base leading-8 text-ink-soft">{bio}</p> : <p className="mt-3 text-sm leading-7 text-ink-soft">{isFa ? "معرفی این پروفایل هنوز اضافه نشده است." : "An introduction has not been added to this profile yet."}</p>}
            </section>

            {expertise.length > 0 && <section className="surface-raised p-5 sm:p-7" aria-labelledby="writer-expertise-heading">
              <SectionHeading id="writer-expertise-heading" icon={Sparkles} fa="حوزه‌های اعلام‌شده" en="Self-described expertise" />
              <div className="mt-4 flex flex-wrap gap-2">{expertise.map((item, i) => <Badge key={i} variant="neutral" dir="auto" className="bg-surface-dim px-3 py-1.5 font-body text-sm font-semibold normal-case tracking-normal text-ink">{item}</Badge>)}</div>
            </section>}

            {(experience.length > 0 || education.length > 0 || languages.length > 0) && <section className="grid gap-4 md:grid-cols-2">
              {experience.length > 0 && <div className="surface-raised p-5 sm:p-6"><SectionHeading icon={BriefcaseBusiness} fa="تجربه و سوابق" en="Experience" /><ul className="mt-4 space-y-3">{experience.map((item, i) => <li key={i} dir="auto" className="border-s-2 border-brand-deep ps-3 text-sm leading-7 text-ink-soft">{item}</li>)}</ul></div>}
              {education.length > 0 && <div className="surface-raised p-5 sm:p-6"><SectionHeading icon={GraduationCap} fa="تحصیلات و گواهی‌های اعلام‌شده" en="Self-reported education & credentials" /><ul className="mt-4 space-y-3">{education.map((item, i) => <li key={i} dir="auto" className="border-s-2 border-line ps-3 text-sm leading-7 text-ink-soft">{item}</li>)}</ul></div>}
              {languages.length > 0 && <div className="surface-raised p-5 sm:p-6 md:col-span-2"><SectionHeading icon={Languages} fa="زبان‌ها" en="Languages" /><ul className="mt-4 flex flex-wrap gap-2">{languages.map((item, i) => <li key={i}><Badge variant="muted" dir="auto" className="bg-surface px-3 py-1.5 font-body text-sm font-normal normal-case tracking-normal text-ink">{item}</Badge></li>)}</ul></div>}
            </section>}

            {author.articles.length > 0 && <section className="surface-raised p-5 sm:p-7" aria-labelledby="writer-articles-heading">
              <div className="flex flex-wrap items-end justify-between gap-3"><SectionHeading id="writer-articles-heading" icon={BookOpen} fa="مقاله‌ها و یادداشت‌ها" en="Articles & notes" /><span className="font-mono text-[10px] uppercase tracking-wider text-ink-soft">{author.articles.length} {isFa ? "مطلب" : "published"}</span></div>
              <ul className="mt-4 grid gap-3 sm:grid-cols-2">{author.articles.map((article) => <li key={article.slug}><Link href={'/log/' + article.slug} className="hover-lift group flex min-h-14 items-center justify-between gap-3 rounded-base border-2 border-border bg-secondary-background px-4 py-3 shadow-shadow hover:bg-surface-dim focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-deep"><span dir="auto" className="font-display text-sm font-bold leading-6">{isFa ? article.titleFa : article.titleEn}</span><RowArrow className="h-4 w-4 shrink-0 text-brand-deep" aria-hidden /></Link></li>)}</ul>
            </section>}

            {author.recipes.length > 0 && <section className="surface-raised p-5 sm:p-7" aria-labelledby="writer-recipes-heading">
              <div className="flex flex-wrap items-end justify-between gap-3"><SectionHeading id="writer-recipes-heading" icon={ChefHat} fa="دستورهای نوشته‌شده" en="Recipes" /><span className="font-mono text-[10px] uppercase tracking-wider text-ink-soft">{author.recipes.length} {isFa ? "دستور" : "published"}</span></div>
              <ul className="mt-4 grid gap-3 sm:grid-cols-2">{author.recipes.map((recipe) => <li key={recipe.slug}><Link href={'/recipes/' + recipe.slug} className="hover-lift group flex min-h-14 items-center justify-between gap-3 rounded-base border-2 border-border bg-secondary-background px-4 py-3 shadow-shadow hover:bg-surface-dim focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-deep"><span dir="auto" className="font-display text-sm font-bold leading-6">{isFa ? recipe.titleFa : recipe.titleEn}</span><span dir="ltr" className="shrink-0 font-mono text-[9px] text-ink-soft">{recipe.variationCount}×</span></Link></li>)}</ul>
            </section>}
            {author.authoredVariations.length > 0 && <section className="surface-raised p-5 sm:p-7" aria-labelledby="writer-variations-heading">
              <div className="flex flex-wrap items-end justify-between gap-3"><SectionHeading id="writer-variations-heading" icon={ChefHat} fa="روایت‌های نوشته‌شده" en="Written variations" /><span className="font-mono text-[10px] uppercase tracking-wider text-ink-soft">{author.authoredVariations.length} {isFa ? "روایت" : "variations"}</span></div>
              <ul className="mt-4 grid gap-3 sm:grid-cols-2">{author.authoredVariations.map((variation) => <li key={variation.familySlug + "/" + variation.slug}><Link href={'/recipes/' + variation.familySlug + '/' + variation.slug} className="hover-lift group flex min-h-14 items-center justify-between gap-3 rounded-base border-2 border-border bg-secondary-background px-4 py-3 shadow-shadow hover:bg-surface-dim focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-deep"><span className="min-w-0"><span dir="auto" className="block font-display text-sm font-bold leading-6">{isFa ? variation.nameFa : variation.nameEn}</span><span dir="auto" className="block truncate text-xs leading-5 text-ink-soft">{isFa ? variation.familyTitleFa : variation.familyTitleEn}</span></span><RowArrow className="h-4 w-4 shrink-0 text-brand-deep" aria-hidden /></Link></li>)}</ul>
            </section>}
          </div>
        </div>
      </section>
    </div>
  );
}
