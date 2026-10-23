import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { getProducts, getPublicProductBySlug, normalizeFa } from "@/data";
import { ProductScreen } from "@/screens/product-screen";
import { ProductContentProvider } from "@/data/client";
import { serializeJsonLd } from "@/lib/seo/jsonld";

/**
 * /shop/:slug — PANTRY ITEM, real server route (R5a item 2).
 * generateStaticParams bakes the published shelf at build time; ISR
 * (revalidate: 60) + the R4a revalidate engine (which purges
 * /shop/[slug] on every publish/unpublish) keep it honest. Metadata +
 * Product/BreadcrumbList JSON-LD render SERVER-SIDE; the interactive
 * bilingual body hydrates as ProductScreen. Unknown/unpublished slugs
 * get a REAL 404 status (not-found.tsx design).
 */
export const revalidate = 60;

/** ONE deduped read shared by generateMetadata + the page (≤3 queries). */
const readPublicProduct = cache(async (slug: string) => {
  try {
    return await getPublicProductBySlug(slug);
  } catch {
    return null;
  }
});

export async function generateStaticParams() {
  return getProducts().then((products) => products.map((p) => ({ slug: p.slug })));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const product = await readPublicProduct(slug);
  if (!product) {
    return { title: "محصول پیدا نشد" };
  }
  const image = product.image ?? product.images?.[0];
  return {
    title: product.name_fa,
    description: product.blurb_fa,
    alternates: { canonical: `/shop/${product.slug}` },
    openGraph: {
      title: `${product.name_fa} | BYTE`,
      description: product.blurb_fa,
      url: `/shop/${product.slug}`,
      ...(image
        ? { images: [{ url: absoluteUrl(image), alt: product.name_fa }] }
        : {}),
    },
  };
}

/** media URLs may be root-relative; JSON-LD/OG need absolute form */
function absoluteUrl(src: string): string {
  return /^https?:\/\//i.test(src) ? src : `https://byte.food${src}`;
}

/**
 * OFFERS parsing — prices are EDITORIAL display strings, never computed
 * ("۸۵۰٬۰۰۰ تومان" / "850,000 IRR"). A numeric offer ships ONLY when the
 * EN string carries an explicit IRR marker + a parseable number (Persian/
 * Arabic digits normalized). Anything else → availability-only offer.
 * Honest: no invented currency, no invented amount.
 */
function parseIrrOffer(priceEn: string | undefined): { price: string; priceCurrency: "IRR" } | null {
  if (!priceEn || !/irr/i.test(priceEn)) return null;
  const digits = normalizeFa(priceEn).replace(/[^\d]/g, "");
  // H1 — positivity check without BigInt literals (works for ANY length):
  // strip leading zeros; an empty remainder means the amount is zero.
  if (!digits.replace(/^0+/, "")) return null;
  return { price: digits, priceCurrency: "IRR" };
}

export default async function ShopProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const product = await readPublicProduct(slug);
  if (!product) notFound();

  const image = product.image ?? product.images?.[0];
  const offer = parseIrrOffer(product.price_en);

  const productLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name_fa,
    ...(product.name_en ? { alternateName: product.name_en } : {}),
    description: product.blurb_fa,
    ...(product.sku ? { sku: product.sku } : {}),
    ...(image ? { image: [absoluteUrl(image)] } : {}),
    brand: { "@type": "Brand", name: "BYTE — Digital Food Culture" },
    offers: {
      "@type": "Offer",
      url: `https://byte.food/shop/${product.slug}`,
      itemCondition: "https://schema.org/NewCondition",
      availability: product.in_stock
        ? "https://schema.org/InStock"
        : "https://schema.org/OutOfStock",
      ...(offer ?? {}),
    },
  };

  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "خانه", item: "https://byte.food" },
      { "@type": "ListItem", position: 2, name: "قفسه‌ی بایت", item: "https://byte.food/shop" },
      { "@type": "ListItem", position: 3, name: product.name_fa, item: `https://byte.food/shop/${product.slug}` },
    ],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(productLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbLd) }} />
      <ProductContentProvider product={product}>
        <ProductScreen slug={slug} />
      </ProductContentProvider>
    </>
  );
}
