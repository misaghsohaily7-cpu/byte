import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getAdminProductByRef } from "@/lib/repositories/products";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin — Product",
  robots: { index: false, follow: false },
};

/**
 * U — legacy /admin/products/[id] (the old B4 full editor) is now a 307
 * redirect to the UNIFIED editor (/admin/products/{slug}/edit). Accepts
 * BOTH the product cuid and the slug. Unknown ref → the existing 404
 * boundary.
 */
export default async function ProductRedirectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: ref } = await params;
  const product = await getAdminProductByRef(ref);
  if (!product) notFound();
  redirect(`/admin/products/${product.slug}/edit`);
}
