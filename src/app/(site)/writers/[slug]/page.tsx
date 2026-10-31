import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getAuthorProfileBySlug } from "@/data";
import { serializeJsonLd } from "@/lib/seo/jsonld";
import { WriterProfileScreen } from "@/screens/writer-profile-screen";

/** Public, server-rendered author page. */
export const revalidate = 60;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const author = await getAuthorProfileBySlug(slug);
  if (!author) return { title: "نویسنده پیدا نشد", robots: { index: false, follow: false } };
  const description = author.bio_fa || author.bio_en || author.editor_profile.headlineFa || author.editor_profile.headlineEn || (author.name + " — BYTE author profile");
  const title = author.name + (author.title ? " — " + author.title : "") + " | BYTE";
  return {
    title,
    description: description.slice(0, 300),
    alternates: { canonical: "/writers/" + author.slug },
    openGraph: { type: "profile", title, description: description.slice(0, 300), url: "/writers/" + author.slug, ...(author.avatar ? { images: [{ url: author.avatar, alt: author.name }] } : {}) },
    twitter: { card: "summary_large_image", title, description: description.slice(0, 300), ...(author.avatar ? { images: [author.avatar] } : {}) },
  };
}

export default async function WriterPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const author = await getAuthorProfileBySlug(slug);
  if (!author) notFound();

  const base = "https://byte.food";
  const person = {
    "@type": "Person",
    name: author.name,
    ...(author.username ? { alternateName: "@" + author.username } : {}),
    ...(author.title || author.editor_profile.headlineEn || author.editor_profile.headlineFa ? { jobTitle: author.editor_profile.headlineEn || author.editor_profile.headlineFa || author.title } : {}),
    ...(author.bio_en || author.bio_fa ? { description: author.bio_en || author.bio_fa } : {}),
    ...(author.avatar ? { image: author.avatar.startsWith("http") ? author.avatar : base + author.avatar } : {}),
    ...(author.editor_profile.socialLinks.length ? { sameAs: author.editor_profile.socialLinks.map((link) => link.url) } : {}),
    ...((author.editor_profile.expertiseEn.length || author.editor_profile.expertiseFa.length) ? { knowsAbout: [...new Set([...author.editor_profile.expertiseEn, ...author.editor_profile.expertiseFa])] } : {}),
    url: base + "/writers/" + author.slug,
    worksFor: { "@type": "Organization", name: "BYTE — Digital Food Culture", url: base },
  };
  const profilePage = { "@context": "https://schema.org", "@type": "ProfilePage", mainEntity: person };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(profilePage) }} />
      <WriterProfileScreen author={{
        name: author.name,
        username: author.username,
        title: author.title,
        role: author.role,
        avatar: author.avatar,
        slug: author.slug,
        bioFa: author.bio_fa,
        bioEn: author.bio_en,
        profile: author.editor_profile,
        articles: author.articles.map((article) => ({ slug: article.slug, titleFa: article.title_fa, titleEn: article.title_en, date: article.publish_date })),
        recipes: author.recipes.map((recipe) => ({ slug: recipe.slug, titleFa: recipe.title_fa, titleEn: recipe.title_en, variationCount: recipe.variation_count })),
        authoredVariations: author.authored_variations.map((variation) => ({ familySlug: variation.family_slug, familyTitleFa: variation.family_title_fa, familyTitleEn: variation.family_title_en, slug: variation.slug, nameFa: variation.name_fa, nameEn: variation.name_en })),
      }} />
    </>
  );
}
