"use client";

import { useEffect } from "react";
import Link from "next/link";
import { ArrowLeft, Globe, Handshake, Instagram } from "lucide-react";
import { ProductCard } from "@/components/retro/product-card";
import { RecipeCard } from "@/components/retro/recipe-card";
import { useLanguage } from "@/context/language-context";
import { useContent } from "@/data/client";
import type { Product, RecipeFamily } from "@/data/types";
import { setLiveTabTitle } from "@/components/system/tab-title";

type PartnerProfile = {
  name: string;
  slug: string;
  bio_fa: string | null;
  bio_en: string | null;
  logo?: string;
  website?: string;
  instagram?: string;
  verticals: string[];
  trusted?: boolean;
};

export function PartnerProfileScreen({
  profile,
  storyFa,
  storyEn,
  products,
  recipes,
  websiteUrl,
}: {
  profile: PartnerProfile;
  storyFa: string | null;
  storyEn: string | null;
  products: Product[];
  recipes: RecipeFamily[];
  websiteUrl: string | null;
}) {
  const { isFa } = useLanguage();
  const { getVertical } = useContent();
  useEffect(() => {
    setLiveTabTitle({ fa: `${profile.name} — همکار بایت`, en: `${profile.name} — BYTE partner` });
    return () => setLiveTabTitle(null);
  }, [profile.name]);
  const bio = localized(profile.bio_fa, profile.bio_en, isFa);
  const story = localized(storyFa, storyEn, isFa);
  const storyDir = isFa ? (storyFa ? "rtl" : "ltr") : (storyEn ? "ltr" : "rtl");
  const verticals = profile.verticals.map((id) => getVertical(id)).filter((vertical) => vertical != null);

  return (
    <div className="flex flex-1 flex-col">
      <section className="border-b-2 border-ink bg-cream">
        <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 md:py-12">
          <Link href="/partners" className="inline-flex min-h-10 items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-widest text-brand-deep underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-deep">
            <ArrowLeft className="size-4" aria-hidden />{isFa ? "همهٔ همکاران" : "All partners"}
          </Link>

          <div className="mt-6 flex flex-wrap items-center gap-4">
            {profile.logo ? (
              <img src={profile.logo} alt="" width={88} height={88} className="size-[88px] shrink-0 border-2 border-ink object-cover shadow-hard-sm" />
            ) : (
              <span aria-hidden className="flex size-[88px] shrink-0 items-center justify-center border-2 border-ink bg-surface font-display text-4xl font-bold shadow-hard-sm">{profile.name.slice(0, 1).toUpperCase()}</span>
            )}
            <div className="min-w-0 flex-1">
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-brand-deep">BYTE · {isFa ? "همکار" : "PARTNER"}</p>
              <h1 dir="auto" className="mt-1 break-words font-display text-3xl font-bold leading-tight sm:text-4xl">{profile.name}</h1>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {profile.trusted && <span className="border-2 border-ink bg-mustard px-2 py-1 text-xs font-bold">{isFa ? "مورداعتماد BYTE" : "BYTE-trusted"}</span>}
                {verticals.map((vertical) => <span key={vertical.id} className="border-2 border-line bg-surface px-2 py-1 text-xs font-semibold text-ink-soft">{isFa ? vertical.name_fa : vertical.name_en}</span>)}
                {websiteUrl && <a href={websiteUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-2 border-2 border-ink bg-surface px-3 font-mono text-[10px] font-bold uppercase tracking-widest shadow-hard-sm"><Globe className="size-4" aria-hidden />{isFa ? "وب‌سایت" : "Website"}</a>}
                {profile.instagram && <a href={`https://instagram.com/${profile.instagram.replace(/^@/, "")}`} target="_blank" rel="noopener noreferrer" dir="ltr" className="inline-flex min-h-10 items-center gap-2 border-2 border-ink bg-surface px-3 font-mono text-[10px] font-bold tracking-widest shadow-hard-sm"><Instagram className="size-4" aria-hidden />@{profile.instagram.replace(/^@/, "")}</a>}
              </div>
            </div>
          </div>

          {bio && <p dir={isFa ? (profile.bio_fa ? "rtl" : "ltr") : (profile.bio_en ? "ltr" : "rtl")} className="mt-6 max-w-[70ch] border-s-4 border-brand ps-4 text-base leading-8 text-ink-soft">{bio}</p>}
          {story && <section aria-labelledby="partner-story-heading" className="mt-6 max-w-4xl border-2 border-ink bg-surface p-5 shadow-hard-sm sm:p-6">
            <h2 id="partner-story-heading" className="font-display text-lg font-bold">{isFa ? "دربارهٔ این همکار" : "About this partner"}</h2>
            <p dir={storyDir} className="mt-3 whitespace-pre-line text-sm leading-7 text-ink-soft">{story}</p>
          </section>}
        </div>
      </section>

      {products.length > 0 && <section aria-labelledby="partner-products-heading" className="border-b-2 border-ink bg-surface-dim">
        <div className="mx-auto w-full max-w-6xl px-4 py-9 sm:px-6 md:py-12">
          <h2 id="partner-products-heading" className="font-display text-2xl font-bold">{isFa ? "محصولات" : "Products"} <span dir="ltr" className="font-mono text-sm text-ink-soft">({products.length})</span></h2>
          <div className="mt-6 grid items-stretch gap-5 sm:grid-cols-2 lg:grid-cols-3">{products.map((product) => <ProductCard key={product.slug} product={product} />)}</div>
        </div>
      </section>}

      {recipes.length > 0 && <section aria-labelledby="partner-recipes-heading" className="border-b-2 border-ink bg-cream">
        <div className="mx-auto w-full max-w-6xl px-4 py-9 sm:px-6 md:py-12">
          <h2 id="partner-recipes-heading" className="font-display text-2xl font-bold">{isFa ? "دستورها" : "Recipes"} <span dir="ltr" className="font-mono text-sm text-ink-soft">({recipes.length})</span></h2>
          <div className="mt-6 grid items-stretch gap-5 sm:grid-cols-2 lg:grid-cols-3">{recipes.map((recipe) => <RecipeCard key={recipe.slug} recipe={recipe} />)}</div>
        </div>
      </section>}

      {products.length === 0 && recipes.length === 0 && <section className="flex-1 bg-cream px-4 py-8 sm:px-6">
        <div className="mx-auto flex max-w-3xl items-start gap-4 border-2 border-dashed border-line bg-surface p-5 sm:p-7">
          <Handshake className="mt-1 size-6 shrink-0 text-brand-deep" aria-hidden />
          <div><h2 className="font-display text-lg font-bold">{isFa ? "محتوای عمومی هنوز آماده نیست" : "No public items yet"}</h2><p className="mt-2 text-sm leading-6 text-ink-soft">{isFa ? "این پروفایل فعال است؛ وقتی محصول یا دستور عمومی برای نمایش داشته باشد، همین‌جا می‌بینید." : "This partner profile is active. Public products or recipes will appear here when available."}</p></div>
        </div>
      </section>}
    </div>
  );
}

function localized(fa: string | null | undefined, en: string | null | undefined, isFa: boolean) {
  return (isFa ? fa || en : en || fa)?.trim() ?? "";
}
