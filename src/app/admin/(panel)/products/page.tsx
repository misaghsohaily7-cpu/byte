import type { Metadata } from "next";
import { listAdminProducts } from "@/lib/repositories/products";
import { ProductsClient } from "./products-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin — Products",
  robots: { index: false, follow: false },
};

export default async function AdminProductsPage() {
  const initial = await listAdminProducts({ page: 1, pageSize: 10 });
  return <ProductsClient initial={initial} />;
}
