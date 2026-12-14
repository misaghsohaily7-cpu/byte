import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { getProducts, getPublicProductBySlug, normalizeFa } from "@/data";
import { ProductScreen } from "@/screens/product-screen";
import { ProductContentProvider } from "@/data/client";
import { ViewTracker } from "@/components/analytics/view-tracker";
import { serializeJsonLd } from "@/lib/seo/jsonld";
import { buildPageMetadata, resolveSocialImageUrl } from "@/lib/seo/metadata";

/**
 * /shop/:slug — PANTRY ITEM, real server route (R5a item 2).
 */
export const revalidate = 60;

/** ONE deduped read shared by generateMetadata + the page (<=3 queries). */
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
    notFound();
  }
  const image = product.image ?? product.images?.[0];
  return buildPageMetadata({
    title: product.meta_title_fa ?? product.name_fa,
    description: product.meta_description_fa ?? product.blurb_fa,
    fallbackDescription: `${product.name_fa} — مشخصات فنی، وضعیت موجودی و جزئیات محصول در فروشگاه بایت.`,
    canonical: `/shop/${product.slug}`,
    image,
    imageAlt: product.name_fa,
  });
}

/** media URLs may be root-relative; JSON-LD/OG need absolute form */
function absoluteUrl(src: string): string {
  return /^https?:\/\//i.test(src) ? src : `https://byte.food${src}`;
}

/**
 * OFFERS parsing — prices are EDITORIAL display strings, never computed
 * ("۸۵۰٬۰۰۰ تومان" / "850,000 IRR"). A numeric offer ships ONLY when the
 * EN string carries an explicit IRR marker + a parseable number.
 */
function parseIrrOffer(priceEn: string | undefined): { price: string; priceCurrency: "IRR" } | null {
  if (!priceEn || !/irr/i.test(priceEn)) return null;
  const digits = normalizeFa(priceEn).replace(/[^\d]/g, "");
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
  const socialImage = resolveSocialImageUrl(image);
  const offer = parseIrrOffer(product.price_en);

  const productLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name_fa,
    ...(product.name_en ? { alternateName: product.name_en } : {}),
    description: product.blurb_fa,
    ...(product.sku ? { sku: product.sku } : {}),
    image: [absoluteUrl(socialImage)],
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
      { "@type": "ListItem", position: 2, name: "فروشگاه بایت", item: "https://byte.food/shop" },
      { "@type": "ListItem", position: 3, name: product.name_fa, item: `https://byte.food/shop/${product.slug}` },
    ],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(productLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbLd) }} />
      <ViewTracker entityType="product" entityId={product.id || product.slug} />
      <ProductContentProvider product={product}>
        <ProductScreen slug={slug} />
      </ProductContentProvider>
    </>
  );
}
