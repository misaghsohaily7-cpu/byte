import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getRecipeBySlug, getRecipes } from "@/data";
import { RecipeFamilyScreen } from "@/screens/recipe-family-screen";

/**
 * /recipes/:slug — RECIPE FAMILY, real server route (R2 Batch A).
 * generateStaticParams + ISR (revalidate: 60). Per-recipe metadata and
 * the Recipe JSON-LD are rendered SERVER-SIDE — this replaces the old
 * client-side document.head injection (impossible under HashRouter).
 * The interactive body stays the client screen (favorites/save, language).
 */
export const revalidate = 60;

export async function generateStaticParams() {
  return getRecipes().then((recipes) => recipes.map((recipe) => ({ slug: recipe.slug })));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const recipe = await getRecipeBySlug(slug);
  if (!recipe) {
    return { title: "دستور پیدا نشد" };
  }
  return {
    title: recipe.title_fa,
    description: recipe.description_fa,
    alternates: { canonical: `/recipes/${recipe.slug}` },
    openGraph: {
      title: `${recipe.title_fa} | BYTE`,
      description: recipe.description_fa,
      url: `/recipes/${recipe.slug}`,
      images: [{ url: recipe.image, alt: recipe.title_fa }],
    },
  };
}

export default async function RecipeFamilyPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const recipe = await getRecipeBySlug(slug);
  if (!recipe) notFound(); // R4c-1: real 404 status; design lives in not-found.tsx

  /* Server-side JSON-LD — same shape the old client effect produced,
     now present in the initial HTML (crawler-visible without JS). */
  const recipeLd = recipe
    ? {
        "@context": "https://schema.org",
        "@type": "Recipe",
        name: recipe.title_fa,
        description: recipe.description_fa,
        image: `https://byte.food${recipe.image}`,
        recipeCategory: recipe.category,
        recipeYield: `${recipe.variations[0]?.formula.target.pieces ?? ""} تکه`.trim(),
        totalTime: `PT${recipe.prep_min + recipe.cook_min}M`,
        keywords: recipe.tags.join(", "),
        author: recipe.author
          ? {
              "@type": "Person",
              name: recipe.author.name,
              ...(recipe.author.title ? { jobTitle: recipe.author.title } : {}),
              url: `https://byte.food/writers/${recipe.author.slug}`,
            }
          : { "@type": "Organization", name: "BYTE — Digital Food Culture" },
      }
    : null;

  const breadcrumbLd = recipe
    ? {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "خانه", item: "https://byte.food" },
          { "@type": "ListItem", position: 2, name: "دستورها", item: "https://byte.food/recipes" },
          { "@type": "ListItem", position: 3, name: recipe.title_fa, item: `https://byte.food/recipes/${recipe.slug}` },
        ],
      }
    : null;

  /* T1 — FAQPage JSON-LD (EN text when present, else FA) — crawler-visible */
  const faqLd =
    recipe && recipe.faq && recipe.faq.length > 0
      ? {
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: recipe.faq.map((row) => ({
            "@type": "Question",
            name: row.q_en || row.q_fa,
            acceptedAnswer: {
              "@type": "Answer",
              text: row.a_en || row.a_fa,
            },
          })),
        }
      : null;

  return (
    <>
      {recipeLd && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(recipeLd) }} />
      )}
      {breadcrumbLd && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }} />
      )}
      {faqLd && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }} />
      )}
      <RecipeFamilyScreen slug={slug} />
    </>
  );
}
