import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAdminProductByRef } from "@/lib/repositories/products";
import { getRegistries } from "@/lib/repositories/recipes";
import { ProductEditClient } from "./edit-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin — Edit product",
  robots: { index: false, follow: false },
};

/**
 * /admin/products/[id]/edit (B4) — SIMPLE product editor. The [id] param
 * name is forced by the pre-existing R4b editor route; the VALUE is the
 * product slug. View access = any panel role via the (panel) layout; the
 * PUT API independently re-checks the live panel role.
 *
 * NOTE: the Product model has no SEO meta columns — no SEO.DAT section
 * here (schema change required; out of B4 scope).
 * Unknown slug → redirect to /admin/content.
 */
export default async function ProductEditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: slug } = await params;
  const product = await getAdminProductByRef(slug);
  if (!product) redirect("/admin/content");

  const registries = await getRegistries();

  return (
    <div className="space-y-4" dir="ltr">
      <div>
        <h1 className="font-mono text-xl font-bold uppercase tracking-widest">
          Edit product
        </h1>
        <p className="font-mono text-[11px] uppercase tracking-wider text-ink-soft">
          slug: {product.slug} · simple editor (B4) · save revalidates the
          public site
        </p>
      </div>
      <ProductEditClient
        product={{
          id: product.id,
          slug: product.slug,
          nameFa: product.nameFa,
          nameEn: product.nameEn,
          blurbFa: product.blurbFa,
          blurbEn: product.blurbEn,
          priceFa: product.priceFa,
          priceEn: product.priceEn,
          image: product.image,
          whyChoseFa: product.whyChoseFa,
          whyChoseEn: product.whyChoseEn,
          imagesText: product.images.join("\n"),
          verticalId: product.verticalId,
          category: product.category,
          inStock: product.inStock,
          sku: product.sku,
          tagSlugs: product.tagSlugs,
          published: product.published,
          isPro: product.isPro,
        }}
        verticals={registries.verticals}
        tags={registries.tags}
      />
    </div>
  );
}
