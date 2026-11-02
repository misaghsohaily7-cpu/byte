import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPartnerBySlug } from "@/data";
import { serializeJsonLd } from "@/lib/seo/jsonld";
import { safeExternalUrl } from "@/lib/safe-external-url";
import { PartnerProfileScreen } from "@/screens/partner-profile-screen";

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
  const websiteUrl = safeExternalUrl(profile.website);

  const orgLd = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: profile.name,
    ...(profile.logo ? { logo: profile.logo.startsWith("http") ? profile.logo : `https://byte.food${profile.logo}` } : {}),
    ...(websiteUrl ? { url: websiteUrl } : {}),
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(orgLd) }} />
      <PartnerProfileScreen
        profile={profile}
        storyFa={story_fa}
        storyEn={story_en}
        products={products}
        recipes={recipes}
        websiteUrl={websiteUrl}
      />
    </>
  );
}
