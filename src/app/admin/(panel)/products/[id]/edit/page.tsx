import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAdminProductByRef } from "@/lib/repositories/products";
import { getRegistries } from "@/lib/repositories/recipes";
import { ProductEditShell } from "./product-edit-shell";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin — Edit product",
  robots: { index: false, follow: false },
};

/**
 * /admin/products/[id]/edit — U, the UNIFIED product editor. The [id]
 * param name is forced by the pre-existing R4b editor route; the VALUE is
 * the product slug (cuid ids resolve too). ONE shell, ONE tab system
 * (?tab=base|commerce|media|seo), publish ONLY in the shell header. The
 * old "simple editor (B4)" page header is gone.
 *
 * SEO.DAT is real: the Product schema columns (metaTitle/Description FA+EN)
 * exist and the PUT API persists them (no migration needed).
 * Unknown ref → redirect to /admin/content.
 */
export default async function ProductEditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: ref } = await params;
  const product = await getAdminProductByRef(ref);
  if (!product) redirect("/admin/content");

  const registries = await getRegistries();

  return (
    <ProductEditShell
      product={{
        id: product.id,
        slug: product.slug,
        nameFa: product.nameFa,
        nameEn: product.nameEn,
        blurbFa: product.blurbFa,
        blurbEn: product.blurbEn,
        priceFa: product.priceFa,
        priceEn: product.priceEn,
        priceAmountToman: product.priceAmountToman,
        image: product.image,
        whyChoseFa: product.whyChoseFa,
        whyChoseEn: product.whyChoseEn,
        imagesText: product.images.join("\n"),
        verticalId: product.verticalId,
        category: product.category,
        inStock: product.inStock,
        stockQuantity: product.stockQuantity,
        reservedQuantity: product.reservedQuantity,
        sku: product.sku,
        tagSlugs: product.tagSlugs,
        relatedToolIds: product.relatedToolIds,
        published: product.published,
        statusFa: product.statusFa,
        statusEn: product.statusEn,
        isPro: product.isPro,
        metaTitleFa: product.metaTitleFa,
        metaTitleEn: product.metaTitleEn,
        metaDescriptionFa: product.metaDescriptionFa,
        metaDescriptionEn: product.metaDescriptionEn,
      }}
      verticals={registries.verticals}
      tags={registries.tags}
    />
  );
}
