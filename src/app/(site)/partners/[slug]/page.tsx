import type { Metadata } from "next";
import { cache } from "react";
import { notFound } from "next/navigation";
import { getPartnerBySlug } from "@/data";
import { buildBreadcrumbJsonLd, serializeJsonLd } from "@/lib/seo/jsonld";
import { buildPageMetadata } from "@/lib/seo/metadata";
import { safeExternalUrl } from "@/lib/safe-external-url";
import { getFollowSummary } from "@/lib/repositories/follows";
import { PartnerProfileScreen } from "@/screens/partner-profile-screen";

export const revalidate = 60;

const readPartner = cache(getPartnerBySlug);

/**
 * /partners/:slug (PHASE 3A) — public partner profile: hero (logo, story,
 * website/instagram) + approved products + approved recipes. Unknown slug or
 * non-approved partner → 404.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const partner = await readPartner(slug);
  if (!partner) notFound();
  const rawBio = partner.profile.bio_fa?.trim() || partner.profile.bio_en?.trim() || "";
  const description =
    rawBio.length >= 50
      ? rawBio
      : `${rawBio ? `${rawBio} — ` : ""}معرفی، داستان برند، محصولات و دستورهای منتشرشدهٔ همکار ${partner.profile.name} در بایت.`;
  return buildPageMetadata({
    title: `${partner.profile.name} — همکار بایت`,
    description,
    canonical: `/partners/${partner.profile.slug}`,
    image: partner.profile.logo,
    imageAlt: partner.profile.name,
  });
}

export default async function PartnerProfilePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const data = await readPartner(slug);
  if (!data) notFound();

  const { profile, story_fa, story_en, products, recipes } = data;
  const followSummary = await getFollowSummary("partner", profile.slug);
  const websiteUrl = safeExternalUrl(profile.website);

  const orgLd = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: profile.name,
    url: `https://byte.food/partners/${profile.slug}`,
    ...(profile.logo ? { logo: profile.logo.startsWith("http") ? profile.logo : `https://byte.food${profile.logo}` } : {}),
    ...(websiteUrl ? { sameAs: [websiteUrl] } : {}),
  };
  const breadcrumbLd = buildBreadcrumbJsonLd(
    [
      { name: "خانه", url: "/" },
      { name: "همکاران", url: "/partners" },
      { name: profile.name, url: `/partners/${profile.slug}` },
    ],
    "https://byte.food",
  );

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(orgLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbLd) }} />
      <PartnerProfileScreen
        profile={profile}
        storyFa={story_fa}
        storyEn={story_en}
        products={products}
        recipes={recipes}
        websiteUrl={websiteUrl}
        followerCount={followSummary?.count ?? 0}
        followTargetId={followSummary?.targetId ?? profile.slug}
      />
    </>
  );
}
