import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PenLine, ChefHat } from "lucide-react";
import { getAuthorProfileBySlug } from "@/data";
import { serializeJsonLd } from "@/lib/seo/jsonld";
import { memberProfileHref } from "@/lib/username";

/**
 * /writers/:slug (C1) — PUBLIC AUTHOR PROFILE. ISR (revalidate: 60).
 * Server-rendered Persian-first shell (the site's language toggle flips
 * copy client-side where applicable); 404 for unknown slugs and for
 * users without a public profile slug (unpublished authors never exist
 * as pages).
 */
export const revalidate = 60;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const author = await getAuthorProfileBySlug(slug);
  if (!author) return { title: "نویسنده پیدا نشد" };
  return {
    title: `${author.name}${author.title ? ` — ${author.title}` : ""}`,
    description: author.bio_fa ?? author.bio_en ?? undefined,
    alternates: { canonical: `/writers/${author.slug}` },
    openGraph: {
      title: `${author.name} | BYTE`,
      description: author.bio_fa ?? author.bio_en ?? "",
      url: `/writers/${author.slug}`,
      ...(author.avatar ? { images: [{ url: author.avatar, alt: author.name }] } : {}),
    },
  };
}

export default async function WriterPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const author = await getAuthorProfileBySlug(slug);
  if (!author) notFound(); // unknown slug or user without a public slug

  const personLd = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: author.name,
    ...(author.username ? { alternateName: `@${author.username}` } : {}),
    ...(author.title ? { jobTitle: author.title } : {}),
    ...(author.avatar ? { image: author.avatar.startsWith("http") ? author.avatar : `https://byte.food${author.avatar}` } : {}),
    url: author.username ? `https://byte.food${memberProfileHref(author.username)}` : `https://byte.food/writers/${author.slug}`,
    worksFor: { "@type": "Organization", name: "BYTE — Digital Food Culture" },
  };

  return (
    <div className="flex flex-1 flex-col">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(personLd) }}
      />

      {/* ---------------- profile hero ---------------- */}
      <section className="border-b-2 border-ink bg-cream">
        <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 md:py-14">
          

          <div className="mt-5 flex flex-wrap items-center gap-4">
            {author.avatar ? (
              <img
                src={author.avatar}
                alt={author.name}
                width={80}
                height={80}
                className="h-20 w-20 shrink-0 rounded-full border-2 border-ink object-cover shadow-hard-sm"
              />
            ) : (
              <span
                aria-hidden
                className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full surface-raised-sm font-display text-3xl font-bold text-ink"
              >
                {author.name.slice(0, 1).toUpperCase()}
              </span>
            )}
            <div className="min-w-0">
              <h1 dir="auto" className="font-display text-3xl font-bold leading-tight sm:text-4xl">
                {author.name}
              </h1>
              {/* R1 — role badge from user.role (staff editorial vs writer) */}
              <p className="mt-2 flex flex-wrap items-center gap-2">
                {author.username && (
                  <Link href={memberProfileHref(author.username)} dir="ltr" className="inline-flex items-center border-2 border-ink bg-surface px-2 py-1 font-mono text-xs font-bold text-brand-deep shadow-hard-sm hover:bg-surface-dim">
                    @{author.username}
                  </Link>
                )}
                <span
                  dir="rtl"
                  className="inline-flex items-center border-2 border-ink bg-mustard px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-on-accent shadow-hard-sm"
                >
                  {author.role === "admin" || author.role === "editor"
                    ? "سردبیر / EDITOR"
                    : "نویسنده / WRITER"}
                </span>
              </p>
              {author.title && (
                <p dir="auto" className="mt-1 font-mono text-xs font-bold uppercase tracking-widest text-ink-soft">
                  {author.title}
                </p>
              )}
            </div>
          </div>

          {(author.bio_fa || author.bio_en) && (
            <div className="mt-6 space-y-3">
              {author.bio_fa && (
                <p dir="rtl" className="border-s-4 border-brand ps-4 text-lg leading-8 text-ink-soft">
                  {author.bio_fa}
                </p>
              )}
              {author.bio_en && (
                <p dir="ltr" className="border-s-4 border-line ps-4 text-base leading-7 text-ink-soft">
                  {author.bio_en}
                </p>
              )}
            </div>
          )}
        </div>
      </section>

      {/* ---------------- articles ---------------- */}
      <section aria-label="مقالات نویسنده" className="border-b-2 border-ink bg-surface-dim">
        <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
          <h2 className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-[0.2em]">
            <PenLine className="h-4 w-4 text-brand-deep" aria-hidden />
            یادداشت‌ها · NOTES ({author.articles.length})
          </h2>
          {author.articles.length === 0 ? (
            <p className="mt-4 font-mono text-xs text-ink-soft">—</p>
          ) : (
            <ul className="mt-4 space-y-2">
              {author.articles.map((a) => (
                <li key={a.slug}>
                  <Link
                    href={`/log/${a.slug}`}
                    className="flex min-h-[44px] items-center justify-between gap-3 surface-raised-sm px-3 py-2 transition-colors hover:bg-surface-dim"
                  >
                    <span dir="rtl" className="truncate text-sm font-semibold">
                      {a.title_fa}
                    </span>
                    <span dir="ltr" className="shrink-0 font-mono text-[10px] uppercase tracking-wider text-ink-soft">
                      {a.publish_date}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* ---------------- recipes ---------------- */}
      <section aria-label="دستورهای نویسنده" className="flex-1 bg-cream">
        <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
          <h2 className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-[0.2em]">
            <ChefHat className="h-4 w-4 text-brand-deep" aria-hidden />
            دستورها · RECIPES ({author.recipes.length})
          </h2>
          {author.recipes.length === 0 ? (
            <p className="mt-4 font-mono text-xs text-ink-soft">—</p>
          ) : (
            <ul className="mt-4 space-y-2">
              {author.recipes.map((r) => (
                <li key={r.slug}>
                  <Link
                    href={`/recipes/${r.slug}`}
                    className="flex min-h-[44px] items-center justify-between gap-3 surface-raised-sm px-3 py-2 transition-colors hover:bg-surface-dim"
                  >
                    <span dir="rtl" className="truncate text-sm font-semibold">
                      {r.title_fa}
                    </span>
                    <span dir="ltr" className="shrink-0 font-mono text-[10px] uppercase tracking-wider text-ink-soft">
                      {r.variations.length}× VAR
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
