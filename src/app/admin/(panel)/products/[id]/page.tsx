import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getAdminProduct } from "@/lib/repositories/products";
import { ProductEditor } from "./editor/product-editor";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin — Product editor",
  robots: { index: false, follow: false },
};

export default async function ProductEditorPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const product = await getAdminProduct(id);
  if (!product) notFound();
  return <ProductEditor initial={product} />;
}
