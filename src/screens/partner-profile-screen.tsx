"use client";

import { useEffect } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Globe, Handshake, Instagram } from "lucide-react";
import { ProductCard } from "@/components/retro/product-card";
import { RecipeCard } from "@/components/retro/recipe-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Surface } from "@/components/ui/surface";
import { useLanguage } from "@/context/language-context";
import { useContent } from "@/data/client";
import type { Product, RecipeFamily } from "@/data/types";
import { setLiveTabTitle } from "@/components/system/tab-title";
import { FollowButton } from "@/components/social/follow-button";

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
  followerCount = 0,
  followTargetId,
}: {
  profile: PartnerProfile;
  storyFa: string | null;
  storyEn: string | null;
  products: Product[];
  recipes: RecipeFamily[];
  websiteUrl: string | null;
  followerCount?: number;
  followTargetId?: string;
}) {
  const { isFa } = useLanguage();
  const Arrow = isFa ? ArrowRight : ArrowLeft;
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
      <section className="border-b-2 border-border bg-cream">
        <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 md:py-12">
          <Link href="/partners" className="inline-flex min-h-10 items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-widest text-brand-deep underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-deep">
            <Arrow className="size-4" aria-hidden />{isFa ? "همهٔ همکاران" : "All partners"}
          </Link>

          <div className="mt-6 flex flex-wrap items-center gap-4">
            {profile.logo ? (
              <img src={profile.logo} alt="" width={88} height={88} fetchPriority="high" loading="eager" decoding="async" className="size-[88px] shrink-0 rounded-base border-2 border-border object-cover shadow-hard-sm" />
            ) : (
              <span aria-hidden className="flex size-[88px] shrink-0 items-center justify-center rounded-base border-2 border-border bg-secondary-background font-display text-4xl font-bold shadow-hard-sm">{profile.name.slice(0, 1).toUpperCase()}</span>
            )}
            <div className="min-w-0 flex-1">
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-brand-deep">BYTE · {isFa ? "همکار" : "PARTNER"}</p>
              <h1 dir="auto" className="mt-1 break-words font-display text-3xl font-bold leading-tight sm:text-4xl">{profile.name}</h1>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <FollowButton
                  targetType="partner"
                  targetId={followTargetId ?? profile.slug}
                  initialCount={followerCount}
                  size="sm"
                />
                {profile.trusted && <Badge variant="mustard" className="text-xs">{isFa ? "مورداعتماد BYTE" : "BYTE-trusted"}</Badge>}
                {verticals.map((vertical) => <Badge key={vertical.id} variant="muted" className="text-xs font-semibold normal-case tracking-normal">{isFa ? vertical.name_fa : vertical.name_en}</Badge>)}
                {websiteUrl && <Button asChild size="sm" variant="outline"><a href={websiteUrl} target="_blank" rel="noopener noreferrer"><Globe className="size-4" aria-hidden />{isFa ? "وب‌سایت" : "Website"}</a></Button>}
                {profile.instagram && <Button asChild size="sm" variant="outline"><a href={`https://instagram.com/${profile.instagram.replace(/^@/, "")}`} target="_blank" rel="noopener noreferrer" dir="ltr"><Instagram className="size-4" aria-hidden />@{profile.instagram.replace(/^@/, "")}</a></Button>}
              </div>
            </div>
          </div>

          {bio && <p dir={isFa ? (profile.bio_fa ? "rtl" : "ltr") : (profile.bio_en ? "ltr" : "rtl")} className="mt-6 max-w-[70ch] border-s-4 border-brand ps-4 text-base leading-8 text-ink-soft">{bio}</p>}
          {story && <section aria-labelledby="partner-story-heading" className="mt-6 max-w-4xl rounded-base border-2 border-border bg-secondary-background p-5 shadow-shadow sm:p-6">
            <h2 id="partner-story-heading" className="font-display text-lg font-bold">{isFa ? "دربارهٔ این همکار" : "About this partner"}</h2>
            <p dir={storyDir} className="mt-3 whitespace-pre-line text-sm leading-7 text-ink-soft">{story}</p>
          </section>}
        </div>
      </section>

      {products.length > 0 && <section aria-labelledby="partner-products-heading" className="border-b-2 border-border bg-surface-dim">
        <div className="mx-auto w-full max-w-6xl px-4 py-9 sm:px-6 md:py-12">
          <h2 id="partner-products-heading" className="font-display text-2xl font-bold">{isFa ? "محصولات" : "Products"} <span dir="ltr" className="font-mono text-sm text-ink-soft">({products.length})</span></h2>
          <div className="mt-6 grid items-stretch gap-5 sm:grid-cols-2 lg:grid-cols-3">{products.map((product) => <ProductCard key={product.slug} product={product} />)}</div>
        </div>
      </section>}

      {recipes.length > 0 && <section aria-labelledby="partner-recipes-heading" className="border-b-2 border-border bg-cream">
        <div className="mx-auto w-full max-w-6xl px-4 py-9 sm:px-6 md:py-12">
          <h2 id="partner-recipes-heading" className="font-display text-2xl font-bold">{isFa ? "دستورها" : "Recipes"} <span dir="ltr" className="font-mono text-sm text-ink-soft">({recipes.length})</span></h2>
          <div className="mt-6 grid items-stretch gap-5 sm:grid-cols-2 lg:grid-cols-3">{recipes.map((recipe) => <RecipeCard key={recipe.slug} recipe={recipe} />)}</div>
        </div>
      </section>}

      {products.length === 0 && recipes.length === 0 && <section className="flex-1 bg-cream px-4 py-8 sm:px-6">
        <Surface variant="dashed" className="mx-auto flex max-w-3xl items-start gap-4 p-5 sm:p-7">
          <Handshake className="mt-1 size-6 shrink-0 text-brand-deep" aria-hidden />
          <div><h2 className="font-display text-lg font-bold">{isFa ? "محتوای عمومی هنوز آماده نیست" : "No public items yet"}</h2><p className="mt-2 text-sm leading-6 text-ink-soft">{isFa ? "این پروفایل فعال است؛ وقتی محصول یا دستور عمومی برای نمایش داشته باشد، همین‌جا می‌بینید." : "This partner profile is active. Public products or recipes will appear here when available."}</p></div>
        </Surface>
      </section>}
    </div>
  );
}

function localized(fa: string | null | undefined, en: string | null | undefined, isFa: boolean) {
  return (isFa ? fa || en : en || fa)?.trim() ?? "";
}
