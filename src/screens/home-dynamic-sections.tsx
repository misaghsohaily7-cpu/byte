"use client";

/**
 * Homepage discovery sections appended after the main hero. The spotlight
 * itself lives in HomeScreen; this component renders recent and category
 * discovery lists from server-fetched public data.
 */

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { UI, useContent } from "@/data/client";
import { getVerticalColor } from "@/lib/vertical-colors";
import { RecipeCard } from "@/components/retro/recipe-card";
import { ArticleCard } from "@/components/retro/article-card";
import { ProductCard } from "@/components/retro/product-card";
import { HomeCardRail } from "@/components/retro/home-card-rail";
import { verticalPageHref } from "@/lib/vertical-routes";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CALCULATORS } from "@/lib/tools/calculator-registry";
import { CALCULATOR_ICONS } from "@/lib/tools/calculator-icons";
import { RetroButton } from "@/components/retro/retro-button";
import { Input } from "@/components/ui/input";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { useToast } from "@/hooks/use-toast";
import type { RecipeCardSummary, Vertical } from "@/data/types";

export type ExploreGroup = { vertical: Vertical; recipes: RecipeCardSummary[] };

function SectionHeading({ title }: { title: string }) {
  return (
    <div className="mb-6">
      <h2 className="font-display text-2xl font-bold sm:text-3xl">{title}</h2>
    </div>
  );
}

export function HomeDynamicSections({
  recentRecipes,
  exploreVerticals,
}: {
  recentRecipes: RecipeCardSummary[];
  exploreVerticals: ExploreGroup[];
}) {
  const { t, isFa } = useLanguage();
  const { getLatestArticles, getProducts } = useContent();
  const ui = UI.home as Record<string, string>;
  const shopUi = UI.shop as Record<string, string>;
  const toolsUi = UI.tools as Record<string, string>;
  const aboutUi = UI.about as Record<string, string>;
  const Arrow = isFa ? ArrowLeft : ArrowRight;
  const latestArticles = getLatestArticles(8);
  const featuredProducts = getProducts().slice(0, 8);
  const liveTools = CALCULATORS.filter((calculator) => calculator.status === "live");

  return (
    <>
      {/* ---------------- recently added (PHASE 1.3) ---------------- */}
      {recentRecipes.length > 0 && (
        <section data-reveal aria-label={isFa ? "تازه اضافه‌شده‌ها" : "Recently Added"} className="border-b-2 border-ink bg-cream">
          <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6">
            <SectionHeading title={isFa ? "تازه اضافه‌شده‌ها" : "Recently Added"} />
            <HomeCardRail
              label={isFa ? "دستورهای تازه اضافه‌شده" : "Recently added recipes"}
              isFa={isFa}
              allHref="/recipes"
              allLabel={isFa ? "همهٔ دستورها" : "ALL RECIPES"}
            >
              {recentRecipes.map((recipe) => (
                <RecipeCard key={recipe.slug} recipe={recipe} />
              ))}
            </HomeCardRail>
          </div>
        </section>
      )}

      {/* ---------------- explore categories (PHASE 1.3) ---------------- */}
      {exploreVerticals.length > 0 && (
        <section data-reveal aria-label={isFa ? "کاوش دسته‌ها" : "Explore Categories"} className="border-b-2 border-ink bg-surface">
          <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6">
            <SectionHeading title={isFa ? "کاوش دسته‌ها" : "Explore Categories"} />
            <Tabs dir={isFa ? "rtl" : "ltr"} defaultValue={exploreVerticals[0].vertical.id}>
              <TabsList
                aria-label={isFa ? "انتخاب ورتیکال برای کاوش دستورها" : "Choose a vertical to explore recipes"}
                className="h-auto w-full max-w-full justify-start gap-1 overflow-x-auto rounded-none border-b-2 border-ink bg-transparent p-0 pb-1"
              >
                {exploreVerticals.map(({ vertical, recipes }) => {
                  const color = getVerticalColor(vertical.color);
                  return (
                    <TabsTrigger
                      key={vertical.id}
                      value={vertical.id}
                      {...color.data}
                      className="min-h-11 min-w-24 flex-none justify-center gap-2 border-2 border-ink bg-surface px-3 py-2 font-body text-sm font-bold text-ink shadow-hard-xs transition-colors data-[state=active]:bg-[var(--vertical-primary)] data-[state=active]:text-[var(--vertical-text)] data-[state=active]:shadow-hard-sm"
                    >
                      <span>{isFa ? vertical.name_fa : vertical.name_en}</span>
                      <span dir="ltr" className="font-mono text-[10px] opacity-75">
                        {recipes.length.toLocaleString(isFa ? "fa-IR" : "en-US")}
                      </span>
                    </TabsTrigger>
                  );
                })}
              </TabsList>

              {exploreVerticals.map(({ vertical, recipes }) => {
                const color = getVerticalColor(vertical.color);
                return (
                  <TabsContent key={vertical.id} value={vertical.id} className="mt-5">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span aria-hidden {...color.data} className={`inline-block size-3 shrink-0 border-2 border-ink ${color.bg}`} />
                        <div className="min-w-0">
                          <h3 className="font-display text-xl font-bold uppercase">
                            {isFa ? vertical.name_fa : vertical.name_en}
                          </h3>
                          <p className="mt-1 text-xs leading-5 text-ink-soft">
                            {isFa ? vertical.tagline_fa : vertical.tagline_en}
                          </p>
                        </div>
                      </div>
                      <Link
                        href={verticalPageHref(vertical.id)}
                        className="inline-flex min-h-10 shrink-0 items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-widest text-brand-deep"
                      >
                        {t(ui, "explore_vertical")}
                        <Arrow className="h-3.5 w-3.5" aria-hidden />
                      </Link>
                    </div>
                    {recipes.length > 0 ? (
                      <HomeCardRail
                        label={isFa ? `دستورهای ${vertical.name_fa}` : `${vertical.name_en} recipes`}
                        isFa={isFa}
                        allHref={verticalPageHref(vertical.id)}
                        allLabel={isFa ? `همهٔ دستورهای ${vertical.name_fa}` : `ALL ${vertical.name_en} RECIPES`}
                      >
                        {recipes.map((recipe) => <RecipeCard key={recipe.slug} recipe={recipe} />)}
                      </HomeCardRail>
                    ) : (
                      <p className="border-2 border-line bg-surface-dim px-4 py-6 text-sm text-ink-soft">
                        {isFa ? "فعلاً دستوری برای نمایش در این بخش نداریم." : "No recipes to show in this section yet."}
                      </p>
                    )}
                  </TabsContent>
                );
              })}
            </Tabs>
          </div>
        </section>
      )}

      {/* ---------------- latest articles ---------------- */}
      {latestArticles.length > 0 && (
        <section data-reveal aria-label={t(ui, "latest")} className="border-b-2 border-ink bg-cream">
          <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6">
            <div className="mb-6">
              <SectionHeading title={t(ui, "latest")} />
            </div>
            <HomeCardRail
              label={isFa ? "تازه‌ترین مقاله‌ها" : "Latest articles"}
              isFa={isFa}
              allHref="/log"
              allLabel={isFa ? "همهٔ مقاله‌ها" : "ALL ARTICLES"}
            >
              {latestArticles.map((article) => <ArticleCard key={article.slug} article={article} />)}
            </HomeCardRail>
          </div>
        </section>
      )}

      {/* ---------------- products ---------------- */}
      <section data-reveal aria-label={t(shopUi, "title")} className="border-b-2 border-ink bg-surface-dim">
        <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6">
          <div className="mb-6">
            <div>
              <SectionHeading title={t(shopUi, "title")} />
              <p className="-mt-4 max-w-[60ch] text-sm leading-6 text-ink-soft">{t(shopUi, "sub")}</p>
            </div>
          </div>
          {featuredProducts.length > 0 ? (
            <HomeCardRail
              label={isFa ? "محصولات بایت" : "BYTE products"}
              isFa={isFa}
              allHref="/shop"
              allLabel={isFa ? "همهٔ محصولات" : "ALL PRODUCTS"}
            >
              {featuredProducts.map((product) => <ProductCard key={product.slug} product={product} />)}
            </HomeCardRail>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-4 border-2 border-line bg-surface px-5 py-6">
              <p className="text-sm leading-6 text-ink-soft">{t(shopUi, "empty")}</p>
              <Link href="/shop" className="font-mono text-xs font-bold uppercase tracking-widest text-brand-deep">
                {isFa ? "مشاهدهٔ قفسه" : "OPEN THE PANTRY"}
              </Link>
            </div>
          )}
        </div>
      </section>

      {/* ---------------- tools ---------------- */}
      <section data-reveal aria-label={t(toolsUi, "title")} className="border-b-2 border-ink bg-cream">
        <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6">
          <div className="mb-6">
            <div>
              <SectionHeading title={t(toolsUi, "title")} />
              <p className="-mt-4 max-w-[60ch] text-sm leading-6 text-ink-soft">{t(toolsUi, "sub")}</p>
            </div>
          </div>
          <HomeCardRail
            label={isFa ? "ابزارهای فعال بایت" : "Active BYTE tools"}
            isFa={isFa}
            allHref="/tools"
            allLabel={isFa ? "همهٔ ابزارها" : "ALL TOOLS"}
          >
            {liveTools.map((tool) => {
              const vertical = exploreVerticals.find((item) => item.vertical.id === tool.vertical)?.vertical;
              const color = getVerticalColor(vertical?.color ?? "mustard");
              const Icon = CALCULATOR_ICONS[tool.icon];
              return (
                <Link
                  key={tool.id}
                  href={`/tools/${tool.slug}`}
                  {...color.data}
                  className="group flex min-h-44 flex-col border-2 border-ink border-s-4 border-s-[var(--vertical-primary)] bg-surface p-4 shadow-hard-sm transition-colors hover:bg-[var(--vertical-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                >
                  <span className="flex size-10 items-center justify-center border-2 border-ink bg-[var(--vertical-muted)] text-[var(--vertical-primary)]">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <h3 className="mt-3 font-display text-base font-bold leading-snug">
                    {isFa ? tool.nameFa : tool.nameEn}
                  </h3>
                  <p className="mt-1 line-clamp-2 flex-1 text-xs leading-5 text-ink-soft">
                    {isFa ? tool.descFa : tool.descEn}
                  </p>
                  <span className="mt-3 inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-widest text-brand-deep">
                    {isFa ? "باز کردن ابزار" : "OPEN TOOL"}
                    <Arrow className="size-3.5 transition-transform group-hover:translate-x-1 rtl:group-hover:-translate-x-1" aria-hidden />
                  </span>
                </Link>
              );
            })}
          </HomeCardRail>
        </div>
      </section>

      {/* ---------------- about BYTE ---------------- */}
      <section data-reveal aria-label={t(aboutUi, "title")} className="border-b-2 border-ink bg-surface">
        <div className="mx-auto grid w-full max-w-6xl gap-5 px-4 py-12 sm:px-6 md:grid-cols-[minmax(0,1.35fr)_minmax(15rem,0.65fr)] md:py-14">
          <div className="relative overflow-hidden border-2 border-ink border-s-4 border-s-brand bg-cream p-6 shadow-hard sm:p-8">
            <p dir="ltr" className="font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-brand-deep">ABOUT.BYTE</p>
            <h2 className="mt-2 font-display text-2xl font-bold sm:text-3xl">{t(aboutUi, "title")}</h2>
            <p className="body-fa mt-4 max-w-[62ch] text-sm leading-7 text-ink-soft sm:text-base sm:leading-8">
              {t(aboutUi, "lede")}
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <RetroButton asChild tone="primary">
                <Link href="/about">{isFa ? "بیشتر دربارهٔ BYTE" : "MORE ABOUT BYTE"}</Link>
              </RetroButton>
              <RetroButton asChild tone="secondary">
                <Link href="/contact">{isFa ? "تماس با ما" : "CONTACT US"}</Link>
              </RetroButton>
            </div>
          </div>
          <div className="flex min-h-52 flex-col items-center justify-center gap-4 border-2 border-ink bg-ink p-6 text-center text-cream shadow-hard sm:min-h-64">
            <PixelCrumb size={104} />
            <p dir="ltr" className="font-mono text-[10px] font-bold uppercase tracking-[0.24em] text-mustard">
              FOOD × CULTURE × SYSTEMS
            </p>
          </div>
        </div>
      </section>
    </>
  );
}

export function HomeNewsletter() {
  const { t } = useLanguage();
  const ui = UI.home as Record<string, string>;
  const { toast } = useToast();
  const [email, setEmail] = useState("");

  function onSubscribe(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      toast({ description: t(ui, "news_error") });
      return;
    }
    toast({ description: t(ui, "news_ok") });
    setEmail("");
  }

  return (
    <section data-reveal aria-label={t(ui, "news_title")} className="border-t-2 border-ink bg-cream">
      <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6">
        <div className="border-2 border-ink bg-ink p-6 text-cream shadow-hard sm:p-10">
          <div className="grid items-center gap-6 md:grid-cols-[1fr_auto]">
            <div>
              <span aria-hidden className="inline-block border-2 border-mustard px-2 py-1 font-pixel text-[9px] leading-none text-mustard">
                {ui.news_badge}
              </span>
              <h2 className="mt-3 font-display text-2xl font-bold sm:text-3xl">{t(ui, "news_title")}</h2>
              <p className="body-fa mt-2 max-w-[55ch] text-muted-on-dark">{t(ui, "news_text")}</p>
            </div>
            <form onSubmit={onSubscribe} className="flex w-full max-w-md gap-3 md:w-auto">
              <Input
                type="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder={t(ui, "news_placeholder")}
                aria-label={t(ui, "news_placeholder")}
                className="h-12 rounded-none border-2 border-cream bg-surface font-mono text-sm shadow-hard-sm focus-visible:ring-mustard"
              />
              <RetroButton type="submit" tone="mustard" className="h-12 shrink-0 px-4 font-mono text-sm">
                {t(ui, "news_button")}
              </RetroButton>
            </form>
          </div>
        </div>
      </div>
    </section>
  );
}
