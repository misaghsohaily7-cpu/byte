import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BadgeCheck, ChefHat, Instagram, Users } from "lucide-react";

import { findUserByInstagramHandle } from "@/lib/repositories/users";
import { serializeJsonLd } from "@/lib/seo/jsonld";

/**
 * /creators/[handle] (I1) — PUBLIC INFLUENCER PROFILE (stub).
 *
 * Resolves the handle to a role=influencer account (unknown handle →
 * notFound; a handle set on any other role → notFound). Rail I3 replaces
 * this card with the full creator design (recipes grid, stats, follow).
 * ISR 60 like /writers/[slug].
 */
export const revalidate = 60;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ handle: string }>;
}): Promise<Metadata> {
  const { handle } = await params;
  const creator = await findUserByInstagramHandle(handle);
  if (!creator) return { title: "Creator not found | BYTE" };
  return {
    title: `${creator.name ?? `@${creator.instagramHandle}`} — Creator | BYTE`,
    description: creator.bioEn ?? creator.bioFa ?? undefined,
    alternates: { canonical: `/creators/${creator.instagramHandle}` },
    openGraph: {
      title: `${creator.name ?? `@${creator.instagramHandle}`} | BYTE`,
      description: creator.bioEn ?? creator.bioFa ?? "",
      url: `/creators/${creator.instagramHandle}`,
      ...(creator.avatar ? { images: [{ url: creator.avatar, alt: creator.name ?? creator.instagramHandle }] } : {}),
    },
  };
}

export default async function CreatorPage({
  params,
}: {
  params: Promise<{ handle: string }>;
}) {
  const { handle } = await params;
  const creator = await findUserByInstagramHandle(handle);
  if (!creator) notFound();

  const displayName = creator.name ?? `@${creator.instagramHandle}`;
  const personLd = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: displayName,
    ...(creator.specialty ? { jobTitle: creator.specialty } : {}),
    ...(creator.avatar
      ? { image: creator.avatar.startsWith("http") ? creator.avatar : `https://byte.food${creator.avatar}` }
      : {}),
    url: `https://byte.food/creators/${creator.instagramHandle}`,
    sameAs: [`https://instagram.com/${creator.instagramHandle}`],
    worksFor: { "@type": "Organization", name: "BYTE — Digital Food Culture" },
  };

  return (
    <div className="flex flex-1 flex-col" dir="ltr">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(personLd) }}
      />

      <section className="border-b-2 border-ink bg-cream">
        <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 md:py-14">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-brand-deep">
            {"// CREATOR.PROFILE"}
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-4">
            {creator.avatar ? (
              <img
                src={creator.avatar}
                alt={displayName}
                width={80}
                height={80}
                className="h-20 w-20 shrink-0 rounded-full border-2 border-ink object-cover shadow-hard-sm"
              />
            ) : (
              <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-surface-dim shadow-hard-sm">
                <ChefHat className="h-8 w-8 text-ink-soft" aria-hidden />
              </span>
            )}

            <div className="min-w-0">
              <h1 className="flex items-center gap-2 font-display text-3xl font-bold sm:text-4xl">
                {displayName}
                {creator.isVerified && (
                  <BadgeCheck className="h-6 w-6 shrink-0 text-brand" aria-label="Verified creator" />
                )}
              </h1>
              <p className="mt-1 flex flex-wrap items-center gap-2 font-mono text-xs text-ink-soft">
                <a
                  href={`https://instagram.com/${creator.instagramHandle}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 hover:text-ink"
                >
                  <Instagram className="h-3.5 w-3.5" aria-hidden />@{creator.instagramHandle}
                </a>
                {creator.specialty && (
                  <span className="border-2 border-ink px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-widest">
                    {creator.specialty}
                  </span>
                )}
              </p>
            </div>
          </div>

          {typeof creator.instagramFollowers === "number" && (
            <p className="mt-5 inline-flex items-center gap-1.5 border-2 border-ink bg-surface px-2.5 py-1 font-mono text-xs font-bold shadow-hard-sm">
              <Users className="h-3.5 w-3.5" aria-hidden />
              {creator.instagramFollowers.toLocaleString("en-US")} followers
            </p>
          )}

          {(creator.bioFa || creator.bioEn) && (
            <div className="mt-5 space-y-2">
              {creator.bioFa && (
                <p dir="rtl" className="max-w-[65ch] leading-7 text-ink">
                  {creator.bioFa}
                </p>
              )}
              {creator.bioEn && (
                <p className="max-w-[65ch] leading-7 text-ink-soft">{creator.bioEn}</p>
              )}
            </div>
          )}

          <p className="mt-8 font-mono text-[10px] uppercase tracking-wider text-ink-soft">
            Recipes by this creator land here in the next rail.
          </p>
        </div>
      </section>
    </div>
  );
}
