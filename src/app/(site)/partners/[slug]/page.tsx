import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Globe, Instagram } from "lucide-react";
import { getPartnerBySlug } from "@/data";
import { ProductCard } from "@/components/retro/product-card";
import { RecipeCard } from "@/components/retro/recipe-card";
import { serializeJsonLd } from "@/lib/seo/jsonld";

export const revalidate = 60;

/**
 * /partners/:slug (PHASE 3A) — public partner profile: hero (logo, story,
 * website/instagram) + approved products + approved recipes. "Coming soon"
 * when both shelves are empty. Unknown slug or non-approved partner → 404.
 */

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const partner = await getPartnerBySlug(slug);
  if (!partner) return { title: "همکار پیدا نشد" };
  return {
    title: `${partner.profile.name} — همکار بایت`,
    description: partner.profile.bio_fa ?? partner.profile.bio_en ?? undefined,
    alternates: { canonical: `/partners/${partner.profile.slug}` },
    ...(partner.profile.logo ? { openGraph: { images: [{ url: partner.profile.logo }] } } : {}),
  };
}

export default async function PartnerProfilePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const data = await getPartnerBySlug(slug);
  if (!data) notFound();

  const { profile, story_fa, story_en, products, recipes } = data;

  const orgLd = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: profile.name,
    ...(profile.logo ? { logo: profile.logo.startsWith("http") ? profile.logo : `https://byte.food${profile.logo}` } : {}),
    ...(profile.website ? { url: profile.website } : {}),
  };

  return (
    <div className="flex flex-1 flex-col">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(orgLd) }} />

      {/* ---------------- hero ---------------- */}
      <section className="border-b-2 border-ink bg-cream">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-14">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
            {"// PARTNER.PROFILE"}
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-4">
            {profile.logo ? (
              <img src={profile.logo} alt={profile.name} width={88} height={88}
                className="h-[88px] w-[88px] shrink-0 border-2 border-ink object-cover shadow-hard-sm" />
            ) : (
              <span aria-hidden
                className="flex h-[88px] w-[88px] shrink-0 items-center justify-center border-2 border-ink bg-surface font-display text-4xl font-bold shadow-hard-sm">
                {profile.name.slice(0, 1).toUpperCase()}
              </span>
            )}
            <div className="min-w-0">
              <h1 dir="auto" className="font-display text-3xl font-bold leading-tight sm:text-4xl">{profile.name}</h1>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {profile.trusted && (
                  <span className="border-2 border-ink bg-mustard px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase">
                    trusted partner
                  </span>
                )}
                {profile.verticals.map((id) => (
                  <span key={id} className="border-2 border-line bg-surface px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-ink-soft">
                    {id}
                  </span>
                ))}
                {profile.website && (
                  <a href={profile.website} target="_blank" rel="noopener noreferrer"
                    className="inline-flex min-h-[28px] items-center gap-1 border-2 border-ink bg-surface px-2 font-mono text-[10px] font-bold uppercase shadow-hard-sm">
                    <Globe className="h-3 w-3" aria-hidden /> website
                  </a>
                )}
                {profile.instagram && (
                  <a href={`https://instagram.com/${profile.instagram.replace(/^@/, "")}`} target="_blank" rel="noopener noreferrer"
                    className="inline-flex min-h-[28px] items-center gap-1 border-2 border-ink bg-surface px-2 font-mono text-[10px] font-bold uppercase shadow-hard-sm">
                    <Instagram className="h-3 w-3" aria-hidden /> {profile.instagram}
                  </a>
                )}
              </div>
            </div>
          </div>

          {(profile.bio_fa || profile.bio_en) && (
            <div className="mt-6 space-y-3">
              {profile.bio_fa && (
                <p dir="rtl" className="border-s-4 border-brand ps-4 text-lg leading-8 text-ink-soft">{profile.bio_fa}</p>
              )}
              {profile.bio_en && (
                <p dir="ltr" className="border-s-4 border-line ps-4 text-base leading-7 text-ink-soft">{profile.bio_en}</p>
              )}
            </div>
          )}

          {(story_fa || story_en) && (
            <div className="mt-6 border-2 border-ink bg-surface p-5 shadow-hard">
              <p className="font-pixel text-[9px] leading-relaxed text-ink">BRAND.STORY</p>
              {story_fa && <p dir="rtl" className="mt-3 whitespace-pre-line leading-8 text-ink">{story_fa}</p>}
              {story_en && <p dir="ltr" className="mt-3 whitespace-pre-line font-mono text-xs leading-6 text-ink-soft">{story_en}</p>}
            </div>
          )}
        </div>
      </section>

      {/* ---------------- products ---------------- */}
      <section aria-label="partner products" className="border-b-2 border-ink bg-surface-dim">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-14">
          <h2 className="font-mono text-xs font-bold uppercase tracking-[0.2em]">
            محصولات · PRODUCTS ({products.length})
          </h2>
          {products.length === 0 ? (
            <p className="mt-4 font-mono text-xs text-ink-soft">—</p>
          ) : (
            <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {products.map((p) => (
                <ProductCard key={p.slug} product={p} />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ---------------- recipes ---------------- */}
      <section aria-label="partner recipes" className="flex-1 bg-cream">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-14">
          <h2 className="font-mono text-xs font-bold uppercase tracking-[0.2em]">
            دستورها · RECIPES ({recipes.length})
          </h2>
          {recipes.length === 0 ? (
            <p className="mt-4 font-mono text-xs text-ink-soft">—</p>
          ) : (
            <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {recipes.map((r) => (
                <RecipeCard key={r.slug} recipe={r} />
              ))}
            </div>
          )}
          {products.length === 0 && recipes.length === 0 && (
            <p className="mt-8 border-2 border-dashed border-line bg-surface p-8 text-center font-mono text-xs uppercase tracking-widest text-ink-soft">
              coming soon — به‌زودی
            </p>
          )}
          <p className="mt-8">
            <Link href="/partners" className="font-mono text-[11px] font-bold uppercase tracking-widest text-brand-deep hover:text-brand">
              ← all partners · همه همکاران
            </Link>
          </p>
        </div>
      </section>
    </div>
  );
}
