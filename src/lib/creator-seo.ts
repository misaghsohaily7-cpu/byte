import type { Metadata } from "next";

import { truncateMeta } from "@/lib/creator-format";
import { normalizeMetaDescription } from "@/lib/seo/metadata";

/**
 * creator-seo.ts (I3) — PURE metadata + Person JSON-LD builders for the
 * public creator page. Extracted from page.tsx so the OG/Twitter/JSON-LD
 * contract is unit-tested without a DB or the Next runtime.
 */
export type CreatorSeoInput = {
  name: string | null;
  instagramHandle: string;
  bioFa: string | null;
  bioEn: string | null;
  avatar: string | null;
  /** localized specialty label for `knowsAbout` */
  specialtyName?: string | null;
};

export const CREATOR_SITE_URL = "https://byte.food";

const handleOrName = (c: CreatorSeoInput) => c.name ?? `@${c.instagramHandle}`;

export function buildCreatorMetadata(creator: CreatorSeoInput): Metadata {
  const title = `${handleOrName(creator)} (@${creator.instagramHandle}) | BYTE`;
  const description = normalizeMetaDescription(
    truncateMeta(creator.bioFa || creator.bioEn),
    `${handleOrName(creator)} (@${creator.instagramHandle}) — صفحهٔ رسمی سازنده و دستور پخت‌های منتشرشده در بایت.`,
  );

  return {
    title,
    description,
    alternates: { canonical: `/creators/${creator.instagramHandle}` },
    openGraph: {
      type: "profile",
      title: `${handleOrName(creator)} on BYTE`,
      description,
      url: `/creators/${creator.instagramHandle}`,
      siteName: "BYTE",
      locale: "fa_IR",
      alternateLocale: ["en_US"],
      ...(creator.avatar
        ? { images: [{ url: creator.avatar, alt: handleOrName(creator) }] }
        : {}),
    },
    twitter: {
      card: "summary_large_image",
      title: `${handleOrName(creator)} (@${creator.instagramHandle})`,
      description,
      ...(creator.avatar ? { images: [creator.avatar] } : {}),
    },
  };
}

export function buildCreatorPersonJsonLd(
  creator: CreatorSeoInput,
  baseUrl: string = CREATOR_SITE_URL,
): Record<string, unknown> {
  const name = handleOrName(creator);
  return {
    "@context": "https://schema.org",
    "@type": "Person",
    name,
    alternateName: `@${creator.instagramHandle}`,
    ...(creator.bioFa || creator.bioEn ? { description: creator.bioFa || creator.bioEn } : {}),
    ...(creator.avatar
      ? { image: creator.avatar.startsWith("http") ? creator.avatar : `${baseUrl}${creator.avatar}` }
      : {}),
    sameAs: [`https://instagram.com/${creator.instagramHandle}`],
    jobTitle: "Food Creator",
    ...(creator.specialtyName ? { knowsAbout: [creator.specialtyName] } : {}),
    url: `${baseUrl}/creators/${creator.instagramHandle}`,
    worksFor: { "@type": "Organization", name: "BYTE — Digital Food Culture" },
  };
}
