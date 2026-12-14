"use client";

import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  BookOpenText,
  Calculator,
  ChefHat,
  Coffee,
  GlassWater,
  Heart,
  Layers,
  Package,
  Utensils,
  Wheat,
  type LucideIcon,
} from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { useContent } from "@/data/client";
import type { Vertical } from "@/data/types";
import { getVerticalColor } from "@/lib/vertical-colors";
import { CALCULATORS } from "@/lib/tools/calculator-registry";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { ArticleCard } from "@/components/retro/article-card";
import { ProductCard } from "@/components/retro/product-card";
import { RecipeCard } from "@/components/retro/recipe-card";
import { Button } from "@/components/ui/button";
import { Surface } from "@/components/ui/surface";
import { cn } from "@/lib/utils";
import type { PublicPlaylistSummary } from "@/lib/repositories/playlists";

type VerticalProfile = {
  code: string;
  fa: string;
  en: string;
  icon: LucideIcon;
  stampFa: string;
  stampEn: string;
};

const PROFILES: Record<string, VerticalProfile> = {
  cooking: {
    code: "COOK / 01",
    fa: "از غذاهای روزمره تا تکنیک‌های آشپزی؛ دستورها، تجربه‌ها و ابزارهای این بخش را یک‌جا پیدا کنید.",
    en: "From everyday meals to kitchen technique: explore recipes, stories, and tools from this section.",
    icon: Utensils,
    stampFa: "آشپزی · روش · مزه",
    stampEn: "COOK · METHOD · FLAVOR",
  },
  coffee: {
    code: "BREW / 01",
    fa: "از دانه و آسیاب تا نسبت، دما و دم‌آوری؛ جزئیات یک فنجان خوب را کشف کنید.",
    en: "From beans and grind to ratio, temperature, and brewing: discover what makes a better cup.",
    icon: Coffee,
    stampFa: "دانه · آب · زمان",
    stampEn: "BEAN · WATER · TIME",
  },
  bakery: {
    code: "DOUGH / 01",
    fa: "خمیر، تخمیر و فر؛ مسیر نان را از انتخاب آرد تا برش آخر دنبال کنید.",
    en: "Dough, fermentation, and the oven: follow bread from flour selection to the final slice.",
    icon: Wheat,
    stampFa: "آرد · تخمیر · فر",
    stampEn: "FLOUR · PROOF · OVEN",
  },
  pastry: {
    code: "PASTRY / 01",
    fa: "دقت در لایه‌ها، بافت و دما؛ دستورها و دانستنی‌های شیرینی‌پزی در یک مسیر.",
    en: "Precision in layers, texture, and temperature: recipes and know-how for pastry work.",
    icon: Layers,
    stampFa: "لایه · بافت · دما",
    stampEn: "LAYER · TEXTURE · HEAT",
  },
  drinks: {
    code: "POUR / 01",
    fa: "ترکیب طعم‌ها، یخ و روش سرو؛ نوشیدنی مناسب هر لحظه را بسازید و پیدا کنید.",
    en: "Balance flavors, ice, and serving style: make and find a drink for every moment.",
    icon: GlassWater,
    stampFa: "ترکیب · تعادل · سرو",
    stampEn: "BLEND · BALANCE · SERVE",
  },
  health: {
    code: "BALANCE / 01",
    fa: "ایده‌ها و دستورهایی برای انتخاب‌های آگاهانه‌تر و متعادل‌تر.",
    en: "Ideas and recipes for more mindful, balanced choices.",
    icon: Heart,
    stampFa: "تعادل · آگاهی · انتخاب",
    stampEn: "BALANCE · MINDFUL · CHOICE",
  },
};

function countLabel(count: number, isFa: boolean): string {
  return new Intl.NumberFormat(isFa ? "fa-IR" : "en-US").format(count);
}

function JumpCard({
  href,
  id,
  title,
  isFa,
  count,
  icon: Icon,
  color,
}: {
  href: string;
  id: string;
  title: string;
  isFa: boolean;
  count: number;
  icon: LucideIcon;
  color: ReturnType<typeof getVerticalColor>;
}) {
  const Arrow = isFa ? ArrowLeft : ArrowRight;
  return (
    <Link href={href} className="group block h-full focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand">
      <Surface {...color.data} variant="raised" interactive className="flex min-h-36 h-full flex-col justify-between p-4 transition-colors group-hover:bg-[var(--vertical-muted)] sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <span className={`inline-flex size-11 items-center justify-center rounded-base border-2 border-border ${color.bg} ${color.text} shadow-hard-xs`}>
            <Icon className="size-5" aria-hidden />
          </span>
          <span dir="ltr" className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-ink-soft">{id}</span>
        </div>
        <div className="mt-5 flex items-end justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold sm:text-xl">{title}</h2>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
              {countLabel(count, isFa)} {isFa ? "مطلب" : "items"}
            </p>
          </div>
          <Arrow className="size-5 shrink-0 text-[var(--vertical-primary)] transition-transform duration-200 group-hover:-translate-x-1 rtl:group-hover:translate-x-1" aria-hidden />
        </div>
      </Surface>
    </Link>
  );
}

function ContentSection({
  id,
  title,
  code,
  href,
  allLabel,
  children,
}: {
  id: string;
  title: string;
  code: string;
  href: string;
  allLabel: string;
  children: React.ReactNode;
}) {
  const { isFa } = useLanguage();
  const Arrow = isFa ? ArrowLeft : ArrowRight;
  return (
    <section id={id} aria-label={title} className="scroll-mt-24 border-b-2 border-border bg-cream">
      <div className="mx-auto w-full max-w-6xl px-4 py-9 sm:px-6 sm:py-12">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b-2 border-line pb-4">
          <div>
            <p dir="ltr" className="font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-ink-soft">{code}</p>
            <h2 className="mt-1 font-display text-2xl font-bold sm:text-3xl">{title}</h2>
          </div>
          <Link href={href} className="pressable-sm group inline-flex min-h-11 items-center gap-2 rounded-base border-2 border-border bg-secondary-background px-3 py-2 font-mono text-[10px] font-bold uppercase tracking-wider shadow-hard-xs transition-colors hover:bg-mustard hover:text-ink-on-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
            {allLabel}<Arrow className="size-4 transition-transform group-hover:-translate-x-0.5 rtl:group-hover:translate-x-0.5" aria-hidden />
          </Link>
        </div>
        {children}
      </div>
    </section>
  );
}

export function VerticalScreen({ vertical, playlists = [] }: { vertical: Vertical; playlists?: PublicPlaylistSummary[] }) {
  const { isFa } = useLanguage();
  const { getArticles, getProducts, getRecipes } = useContent();
  const color = getVerticalColor(vertical.color);
  const profile = PROFILES[vertical.id] ?? {
    code: `BYTE / ${vertical.id.toUpperCase()}`,
    fa: vertical.subtitle_fa || vertical.tagline_fa,
    en: vertical.subtitle_en || vertical.tagline_en,
    icon: ChefHat,
    stampFa: vertical.tagline_fa,
    stampEn: vertical.tagline_en,
  };
  const Icon = profile.icon;
  const recipes = getRecipes(vertical.id);
  const articles = getArticles(vertical.id);
  const products = getProducts(vertical.id);
  const tools = CALCULATORS.filter((tool) => tool.vertical === vertical.id && tool.status === "live");
  const title = isFa ? vertical.name_fa : vertical.name_en;
  const description = isFa ? profile.fa : profile.en;
  const Arrow = isFa ? ArrowLeft : ArrowRight;
  const allLabel = isFa ? "مشاهدهٔ همه" : "VIEW ALL";

  return (
    <div {...color.data} className="flex flex-1 flex-col">
      <Breadcrumbs items={[{ label: title }]} />

      <header className="relative overflow-hidden border-b-2 border-border bg-[var(--vertical-primary)] text-[var(--vertical-text)]">
        <div className="pointer-events-none absolute -end-16 -top-20 size-72 border-[28px] border-ink/[0.06] sm:size-96" aria-hidden />
        <div className="mx-auto grid w-full max-w-6xl gap-8 px-6 py-10 sm:px-8 sm:py-14 lg:grid-cols-[minmax(0,1fr)_minmax(15rem,0.55fr)] lg:items-center lg:gap-12 lg:py-16">
          <div className="relative min-w-0">
            <p dir={isFa ? "rtl" : "ltr"} className={cn("inline-flex items-center gap-2 rounded-base border-2 border-border bg-surface px-2.5 py-1 font-bold text-ink shadow-hard-xs", isFa ? "font-body text-xs" : "font-mono text-[10px] uppercase tracking-[0.22em]")}>
              <span aria-hidden className={`size-2 rounded-[2px] border border-border ${color.bg}`} />
              {isFa ? "بخش‌های بایت" : `BYTE · ${profile.code}`}
            </p>
            <h1 className="mt-4 font-display text-4xl font-black leading-[1.08] sm:text-5xl md:text-6xl">{title}</h1>
            <p className="body-fa mt-5 max-w-[62ch] text-base leading-8 text-[var(--vertical-text)]/90 sm:text-lg">{description}</p>
            <p dir={isFa ? "rtl" : "ltr"} className="mt-5 font-mono text-[10px] font-bold uppercase tracking-[0.22em] text-[var(--vertical-text)]/75">
              {isFa ? profile.stampFa : profile.stampEn}
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button
                asChild
                variant="ink"
                size="lg"
                className="min-h-12 border-border bg-ink text-cream hover:bg-ink/90"
              >
                <Link href="#recipes">
                  {isFa ? "دستورها" : "RECIPES"}
                  <Arrow className="size-4" aria-hidden />
                </Link>
              </Button>
              <Button
                asChild
                variant="outline"
                size="lg"
                className="min-h-12 border-border bg-cream text-ink hover:bg-surface"
              >
                <Link href="#articles">
                  {isFa ? "مقاله‌ها" : "ARTICLES"}
                </Link>
              </Button>
            </div>
          </div>

          <div className="relative mx-auto flex w-full max-w-sm flex-col rounded-base border-2 border-border bg-surface p-4 text-ink shadow-hard sm:p-5 lg:mx-0 lg:justify-self-end">
            <div className="flex items-start justify-between gap-4 border-b border-line pb-4">
              <div className={`flex size-16 items-center justify-center rounded-base border-2 border-border ${color.bg} ${color.text} shadow-hard-sm sm:size-20`}>
                <Icon className="size-8 sm:size-10" strokeWidth={1.6} aria-hidden />
              </div>
              <span dir={isFa ? "rtl" : "ltr"} className={cn("pt-1 font-bold text-ink-soft", isFa ? "font-body text-xs" : "font-mono text-[10px] uppercase tracking-widest")}>{isFa ? title : `SECTION / ${vertical.id.toUpperCase()}`}</span>
            </div>
            <div className="grid grid-cols-3 divide-x divide-line pt-4 text-center [direction:ltr]">
              {[
                [recipes.length, isFa ? "دستور" : "RECIPES"],
                [articles.length, isFa ? "مقاله" : "ARTICLES"],
                [products.length, isFa ? "محصول" : "PRODUCTS"],
              ].map(([count, label]) => (
                <div key={String(label)} className="px-2">
                  <p className="font-display text-2xl font-bold text-ink">{countLabel(Number(count), isFa)}</p>
                  <p className="mt-1 font-mono text-[9px] font-bold uppercase tracking-wider text-ink-soft">{label}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </header>

      <nav aria-label={isFa ? "بخش‌های این صفحه" : "Explore this section"} className="bg-cream">
        <div className="mx-auto grid w-full max-w-6xl grid-cols-2 gap-3 px-4 py-5 sm:px-6 md:grid-cols-4">
          <JumpCard id="RECIPES" href="#recipes" title={isFa ? "دستورها" : "Recipes"} isFa={isFa} count={recipes.length} icon={Utensils} color={color} />
          <JumpCard id="ARTICLES" href="#articles" title={isFa ? "مقاله‌ها" : "Articles"} isFa={isFa} count={articles.length} icon={BookOpenText} color={color} />
          <JumpCard id="PRODUCTS" href="#products" title={isFa ? "محصولات" : "Products"} isFa={isFa} count={products.length} icon={Package} color={color} />
          <JumpCard id="TOOLS" href={tools[0] ? `/tools/${tools[0].slug}` : "/tools"} title={isFa ? "ابزارها" : "Tools"} isFa={isFa} count={tools.length} icon={Calculator} color={color} />
        </div>
      </nav>

      <ContentSection id="recipes" code="01 / RECIPES" title={isFa ? `دستورهای ${title}` : `${title} recipes`} href={`/recipes?vertical=${encodeURIComponent(vertical.id)}`} allLabel={allLabel}>
        {recipes.length ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {recipes.slice(0, 3).map((recipe) => <RecipeCard key={recipe.slug} recipe={recipe} />)}
          </div>
        ) : <EmptyState isFa={isFa} label={isFa ? "هنوز دستوری در این بخش منتشر نشده است." : "No recipes have been published in this section yet."} />}
      </ContentSection>

      <ContentSection id="articles" code={isFa ? "۰۲ / مجله" : "02 / JOURNAL"} title={isFa ? `مقاله‌های ${title}` : `${title} articles`} href={`/log?vertical=${encodeURIComponent(vertical.id)}`} allLabel={allLabel}>
        {articles.length ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {articles.slice(0, 3).map((article) => <ArticleCard key={article.slug} article={article} />)}
          </div>
        ) : <EmptyState isFa={isFa} label={isFa ? "هنوز مقاله‌ای در این بخش منتشر نشده است." : "No articles have been published in this section yet."} />}
      </ContentSection>

      <ContentSection id="products" code={isFa ? "۰۳ / فروشگاه" : "03 / SHOP"} title={isFa ? `محصولات ${title}` : `${title} products`} href={`/shop?vertical=${encodeURIComponent(vertical.id)}`} allLabel={allLabel}>
        {products.length ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {products.slice(0, 3).map((product) => <ProductCard key={product.slug} product={product} />)}
          </div>
        ) : <EmptyState isFa={isFa} label={isFa ? "فعلاً محصولی برای این بخش نداریم." : "There are no products in this section yet."} />}
      </ContentSection>

      {(tools.length > 0 || playlists.length > 0) && (
        <section id="tools" aria-label={isFa ? "ابزارها و مجموعه‌ها" : "Tools and playlists"} className="bg-surface px-4 py-10 sm:px-6 sm:py-12">
          <div className="mx-auto grid w-full max-w-6xl gap-6 md:grid-cols-2">
            {tools.length > 0 && (
              <Surface variant="raised" className="p-5 sm:p-6">
                <p dir="ltr" className="font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-brand-deep">04 / BYTE LAB</p>
                <h2 className="mt-2 font-display text-2xl font-bold">{isFa ? `ابزارهای ${title}` : `${title} tools`}</h2>
                <ul className="mt-5 space-y-2">
                  {tools.map((tool) => <li key={tool.slug}><Link className="flex min-h-12 items-center justify-between gap-3 rounded-base border-2 border-line px-3 py-2 font-semibold transition-colors hover:border-border hover:bg-[var(--vertical-muted)]" href={`/tools/${tool.slug}`}><span>{isFa ? tool.nameFa : tool.nameEn}</span><Arrow className="size-4 shrink-0 text-[var(--vertical-primary)]" aria-hidden /></Link></li>)}
                </ul>
              </Surface>
            )}
            {playlists.length > 0 && (
              <Surface variant="raised" className="p-5 sm:p-6">
                <p dir="ltr" className="font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-brand-deep">05 / CURATED PATHS</p>
                <h2 className="mt-2 font-display text-2xl font-bold">{isFa ? "مجموعه‌های پیشنهادی" : "Curated collections"}</h2>
                <ul className="mt-5 space-y-2">
                  {playlists.slice(0, 5).map((playlist) => <li key={playlist.id}><Link className="flex min-h-12 items-center justify-between gap-3 rounded-base border-2 border-line px-3 py-2 font-semibold transition-colors hover:border-border hover:bg-[var(--vertical-muted)]" href={`/playlists/${playlist.slug}`}><span>{isFa ? playlist.titleFa : playlist.titleEn}</span><Arrow className="size-4 shrink-0 text-[var(--vertical-primary)]" aria-hidden /></Link></li>)}
                </ul>
              </Surface>
            )}
          </div>
        </section>
      )}
    </div>
  );
}

function EmptyState({ isFa, label }: { isFa: boolean; label: string }) {
  const Arrow = isFa ? ArrowLeft : ArrowRight;
  return (
    <Surface variant="dashed" className="p-6 text-center sm:p-9">
      <span className="mx-auto flex size-12 items-center justify-center rounded-base border-2 border-border bg-surface-dim text-ink-soft"><ChefHat className="size-5" aria-hidden /></span>
      <p className="mt-3 text-sm leading-7 text-ink-soft">{label}</p>
      <Link href="/search" className="pressable-sm mt-4 inline-flex min-h-10 items-center gap-2 rounded-base border-2 border-border bg-mustard px-3 py-2 font-mono text-[10px] font-bold uppercase tracking-wider text-ink-on-accent">
        {isFa ? "جست‌وجوی BYTE" : "SEARCH BYTE"}<Arrow className="size-4" aria-hidden />
      </Link>
    </Surface>
  );
}
